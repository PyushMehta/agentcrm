import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Prisma } from '@prisma/client';
import {
  CompaniesRepository,
  CompanyFilters,
  CompanySort,
} from './companies.repository';
import { CompanyTagsRepository } from './repositories/company-tags.repository';
import type { PrismaTransactionClient } from '../prisma/prisma.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { QueryCompaniesDto } from './dto/query-companies.dto';
import { CompanyResponseDto } from './dto/company-response.dto';
import { PaginatedCompaniesResponseDto } from './dto/paginated-companies-response.dto';
import { ContactsService } from '../contacts/contacts.service';
import { PaginatedContactsResponseDto } from '../contacts/dto/paginated-contacts-response.dto';
import { CustomFieldValidator } from '../custom-fields/validators/custom-field.validator';
import { mergeCustomFields } from '../custom-fields/utils/merge-custom-fields.util';
import type { WorkflowEventEntity } from '../workflows/interfaces/workflow-event.interface';

/**
 * Owns Company business rules: duplicate-domain checking, tag resolution,
 * response shaping, and (via `contactsService`) answering "which contacts
 * work here." Every method takes `organizationId` explicitly and passes
 * it straight through to the Repository — identical enforcement pattern
 * to Sprint 2's ContactsService. See docs/AUTHENTICATION.md §8 and
 * docs/02_DATABASE.md §4.
 *
 * `forwardRef(() => ContactsService)` exists because Companies and
 * Contacts have a genuine bidirectional dependency at the domain level —
 * a Contact needs to verify its `companyId` belongs to the caller's
 * Organization (ContactsService → CompaniesService), and a Company needs
 * to list its Contacts (CompaniesService → ContactsService). NestJS's
 * forwardRef is the standard, documented way to wire two modules that
 * legitimately depend on each other, rather than collapsing them into one
 * module or letting one Repository reach into the other's table.
 *
 * Sprint 10: `create` emits a `COMPANY_CREATED` workflow-trigger event via
 * the globally injectable `EventEmitter2` — see DealsService's matching
 * class comment for the full "why an event bus, not a direct call"
 * reasoning.
 */
@Injectable()
export class CompaniesService {
  constructor(
    private readonly companiesRepository: CompaniesRepository,
    private readonly companyTagsRepository: CompanyTagsRepository,
    @Inject(forwardRef(() => ContactsService))
    private readonly contactsService: ContactsService,
    private readonly customFieldValidator: CustomFieldValidator,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /** Sprint 16: `options.client`/`options.emitEvents` exist purely so
   * `ImportExecutorService` can run many `create()` calls inside one
   * shared transaction, without firing one `COMPANY_CREATED` event per
   * imported row — see the matching note on `ContactsService.create`. */
  async create(
    organizationId: string,
    createdById: string,
    dto: CreateCompanyDto,
    options?: { client?: PrismaTransactionClient; emitEvents?: boolean },
  ): Promise<CompanyResponseDto> {
    const client = options?.client;

    if (dto.domain) {
      await this.assertDomainAvailable(
        organizationId,
        dto.domain,
        undefined,
        client,
      );
    }

    const customFieldsResult =
      await this.customFieldValidator.validateCustomFields(
        organizationId,
        'COMPANY',
        dto.customFields,
      );
    if (!customFieldsResult.valid) {
      throw new BadRequestException(
        `Invalid custom fields: ${customFieldsResult.errors.map((e) => `${e.field} ${e.reason}`).join(', ')}`,
      );
    }

    const tags = await this.companyTagsRepository.findOrCreateMany(
      organizationId,
      createdById,
      dto.tags ?? [],
      client,
    );

    const company = await this.companiesRepository.create(
      {
        organizationId,
        createdById,
        name: dto.name,
        legalName: dto.legalName,
        website: dto.website,
        domain: dto.domain,
        email: dto.email,
        phone: dto.phone,
        industry: dto.industry,
        employeeCount: dto.employeeCount,
        annualRevenue:
          dto.annualRevenue === undefined
            ? undefined
            : BigInt(dto.annualRevenue),
        description: dto.description,
        linkedin: dto.linkedin,
        twitter: dto.twitter,
        addressLine1: dto.addressLine1,
        addressLine2: dto.addressLine2,
        city: dto.city,
        state: dto.state,
        country: dto.country,
        postalCode: dto.postalCode,
        timezone: dto.timezone,
        notes: dto.notes,
        customFields: customFieldsResult.values as Prisma.InputJsonValue,
        tagIds: tags.map((tag) => tag.id),
      },
      client,
    );

    const response = CompanyResponseDto.fromEntity(company);
    if (options?.emitEvents !== false) {
      await this.emitWorkflowEvent(organizationId, createdById, response);
    }
    return response;
  }

  async findOne(
    id: string,
    organizationId: string,
  ): Promise<CompanyResponseDto> {
    const company = await this.companiesRepository.findById(id, organizationId);
    if (!company) {
      throw new NotFoundException(`Company ${id} was not found.`);
    }
    return CompanyResponseDto.fromEntity(company);
  }

  async findAll(
    organizationId: string,
    query: QueryCompaniesDto,
  ): Promise<PaginatedCompaniesResponseDto> {
    const filters: CompanyFilters = {
      search: query.search,
      industry: query.industry,
      country: query.country,
      employeeCountMin: query.employeeCountMin,
      employeeCountMax: query.employeeCountMax,
    };
    const sort: CompanySort = { field: query.sortBy, order: query.sortOrder };

    const { items, total } = await this.companiesRepository.findManyPaginated(
      organizationId,
      filters,
      sort,
      query.page,
      query.limit,
    );

    return PaginatedCompaniesResponseDto.build(
      items.map((item) => CompanyResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  /** Sprint 18: `options.client` — see the matching note on
   * `ContactsService.update`. */
  async update(
    id: string,
    organizationId: string,
    createdById: string,
    dto: UpdateCompanyDto,
    options?: { client?: PrismaTransactionClient },
  ): Promise<CompanyResponseDto> {
    const client = options?.client;
    const existing = await this.companiesRepository.findById(
      id,
      organizationId,
      client,
    );
    if (!existing) {
      throw new NotFoundException(`Company ${id} was not found.`);
    }

    if (dto.domain && dto.domain !== existing.domain) {
      await this.assertDomainAvailable(organizationId, dto.domain, id, client);
    }

    let tagIds: string[] | undefined;
    if (dto.tags !== undefined) {
      const tags = await this.companyTagsRepository.findOrCreateMany(
        organizationId,
        createdById,
        dto.tags,
        client,
      );
      tagIds = tags.map((tag) => tag.id);
    }

    let customFields: Prisma.InputJsonValue | undefined;
    if (dto.customFields !== undefined) {
      const result = await this.customFieldValidator.validateCustomFields(
        organizationId,
        'COMPANY',
        dto.customFields,
        { partial: true },
      );
      if (!result.valid) {
        throw new BadRequestException(
          `Invalid custom fields: ${result.errors.map((e) => `${e.field} ${e.reason}`).join(', ')}`,
        );
      }
      customFields = mergeCustomFields(
        existing.customFields as Record<string, unknown> | null,
        result,
      ) as Prisma.InputJsonValue;
    }

    const updated = await this.companiesRepository.update(
      id,
      {
        name: dto.name,
        legalName: dto.legalName,
        website: dto.website,
        domain: dto.domain,
        email: dto.email,
        phone: dto.phone,
        industry: dto.industry,
        employeeCount: dto.employeeCount,
        annualRevenue:
          dto.annualRevenue === undefined
            ? undefined
            : BigInt(dto.annualRevenue),
        description: dto.description,
        linkedin: dto.linkedin,
        twitter: dto.twitter,
        addressLine1: dto.addressLine1,
        addressLine2: dto.addressLine2,
        city: dto.city,
        state: dto.state,
        country: dto.country,
        postalCode: dto.postalCode,
        timezone: dto.timezone,
        notes: dto.notes,
        customFields,
        tagIds,
      },
      client,
    );

    return CompanyResponseDto.fromEntity(updated);
  }

  async remove(
    id: string,
    organizationId: string,
    options?: { client?: PrismaTransactionClient },
  ): Promise<void> {
    const client = options?.client;
    const existing = await this.companiesRepository.findById(
      id,
      organizationId,
      client,
    );
    if (!existing) {
      throw new NotFoundException(`Company ${id} was not found.`);
    }
    await this.companiesRepository.softDelete(id, client);
  }

  async getContacts(
    id: string,
    organizationId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedContactsResponseDto> {
    // 404s on a foreign/nonexistent company before ever touching Contacts —
    // same "don't leak existence across tenants" posture as everywhere
    // else in this codebase (see docs/AUTHENTICATION.md §8).
    await this.findOne(id, organizationId);
    return this.contactsService.findAllByCompany(
      organizationId,
      id,
      page,
      limit,
    );
  }

  /** Used by ContactsService to verify a client-supplied `companyId`
   * actually belongs to the caller's Organization before a Contact is
   * ever linked to it — never trusted at face value just because the
   * foreign key itself is valid. See docs/02_DATABASE.md §4. */
  async assertBelongsToOrganization(
    companyId: string,
    organizationId: string,
  ): Promise<void> {
    const company = await this.companiesRepository.findById(
      companyId,
      organizationId,
    );
    if (!company) {
      throw new NotFoundException(
        `Company ${companyId} was not found in this organization.`,
      );
    }
  }

  /** Used by EmailLinkingService (Sprint 13) to find the Company an email
   * address's domain belongs to, without creating one — mirrors
   * ContactsService.findIdByEmailAddress. An email address's domain (the
   * part after "@") is matched against Company.domain. */
  async findIdByDomain(
    organizationId: string,
    domain: string,
  ): Promise<string | null> {
    const company = await this.companiesRepository.findByDomain(
      organizationId,
      domain,
    );
    return company?.id ?? null;
  }

  /** Used by ImportExecutorService (Sprint 16) to resolve a CSV/JSON
   * import's free-text Company column ("Acme Inc") into a real
   * `companyId` — a case-insensitive exact-name match, never fuzzy,
   * so an import never silently links to the wrong Company. Returns
   * `null` (not an error) when nothing matches — the caller decides
   * whether that's a validation failure or an acceptable "no company." */
  async findIdByName(
    organizationId: string,
    name: string,
  ): Promise<string | null> {
    const company = await this.companiesRepository.findByName(
      organizationId,
      name,
    );
    return company?.id ?? null;
  }

  private async assertDomainAvailable(
    organizationId: string,
    domain: string,
    excludeCompanyId?: string,
    client?: PrismaTransactionClient,
  ): Promise<void> {
    const existing = await this.companiesRepository.findByDomain(
      organizationId,
      domain,
      excludeCompanyId,
      client,
    );
    if (existing) {
      throw new ConflictException(
        `A company with domain "${domain}" already exists in this organization.`,
      );
    }
  }

  /** Never allowed to throw back into the caller — same "automation
   * failures must never break the CRM" posture as DealsService's
   * identically-shaped method. */
  private async emitWorkflowEvent(
    organizationId: string,
    triggeredById: string,
    company: CompanyResponseDto,
  ): Promise<void> {
    const entity: WorkflowEventEntity = {
      companyId: company.id,
      companyName: company.name,
      companyIndustry: company.industry ?? undefined,
    };
    try {
      await this.eventEmitter.emitAsync('COMPANY_CREATED', {
        organizationId,
        triggeredById,
        event: 'COMPANY_CREATED',
        entity,
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }
}
