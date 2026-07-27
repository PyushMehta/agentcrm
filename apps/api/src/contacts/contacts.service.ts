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
  ContactsRepository,
  ContactFilters,
  ContactSort,
} from './contacts.repository';
import { TagsRepository } from './repositories/tags.repository';
import type { PrismaTransactionClient } from '../prisma/prisma.service';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { QueryContactsDto } from './dto/query-contacts.dto';
import { ContactResponseDto } from './dto/contact-response.dto';
import { PaginatedContactsResponseDto } from './dto/paginated-contacts-response.dto';
import { CompaniesService } from '../companies/companies.service';
import { CustomFieldValidator } from '../custom-fields/validators/custom-field.validator';
import { mergeCustomFields } from '../custom-fields/utils/merge-custom-fields.util';
import type { WorkflowEventEntity } from '../workflows/interfaces/workflow-event.interface';

/**
 * Owns Contact business rules: duplicate-email checking, tag resolution,
 * and shaping responses. Every method takes `organizationId` explicitly
 * (never trusted from anywhere but the authenticated request context —
 * see ContactsController) and passes it straight through to the
 * Repository, which is the layer that actually enforces it in SQL. See
 * docs/AUTHENTICATION.md §8 and docs/02_DATABASE.md §4.
 *
 * `forwardRef(() => CompaniesService)` — see the matching note on
 * CompaniesService for why this bidirectional dependency is deliberate,
 * not accidental.
 *
 * Sprint 10: `create` emits a `CONTACT_CREATED` workflow-trigger event via
 * the globally injectable `EventEmitter2`, awaited so any matching
 * Workflow's actions finish before the request returns — see
 * DealsService's matching class comment for the full "why an event bus,
 * not a direct call" reasoning.
 *
 * Sprint 16: `create`'s optional `options.client` lets
 * `ImportExecutorService` (apps/api/src/import-export/) run many
 * `create()` calls inside one shared `prisma.$transaction()` — true
 * "all rows or none" atomicity, reusing this exact method (dedup
 * checking, tag resolution) rather than a parallel bulk-insert path.
 * `options.emitEvents` (default `true`) lets a bulk import opt out of
 * firing one `CONTACT_CREATED` event — and therefore one Notification
 * and one Workflow run — per imported row; every other caller is
 * unaffected by either option.
 *
 * Sprint 18: `update`/`remove` gained the same optional `options.client`
 * — `MergeService` (apps/api/src/duplicate-detection/) calls `update()`
 * to write a merge's winning field values onto the target Contact and
 * `remove()` to soft-delete the source Contact, both inside one shared
 * `prisma.$transaction()` alongside every other table a merge touches —
 * reusing this exact method's dedup checking and tag resolution rather
 * than a parallel merge-write path, same "every write goes through the
 * real Service" invariant Sprint 16's import reuse established.
 */
@Injectable()
export class ContactsService {
  constructor(
    private readonly contactsRepository: ContactsRepository,
    private readonly tagsRepository: TagsRepository,
    @Inject(forwardRef(() => CompaniesService))
    private readonly companiesService: CompaniesService,
    private readonly customFieldValidator: CustomFieldValidator,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(
    organizationId: string,
    createdById: string,
    dto: CreateContactDto,
    options?: { client?: PrismaTransactionClient; emitEvents?: boolean },
  ): Promise<ContactResponseDto> {
    const client = options?.client;

    if (dto.email) {
      await this.assertEmailAvailable(
        organizationId,
        dto.email,
        undefined,
        client,
      );
    }

    if (dto.companyId) {
      await this.companiesService.assertBelongsToOrganization(
        dto.companyId,
        organizationId,
      );
    }

    const customFieldsResult =
      await this.customFieldValidator.validateCustomFields(
        organizationId,
        'CONTACT',
        dto.customFields,
      );
    if (!customFieldsResult.valid) {
      throw new BadRequestException(
        `Invalid custom fields: ${customFieldsResult.errors.map((e) => `${e.field} ${e.reason}`).join(', ')}`,
      );
    }

    const tags = await this.tagsRepository.findOrCreateMany(
      organizationId,
      createdById,
      dto.tags ?? [],
      client,
    );

    const contact = await this.contactsRepository.create(
      {
        organizationId,
        createdById,
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        companyId: dto.companyId,
        jobTitle: dto.jobTitle,
        status: dto.status,
        source: dto.source,
        notes: dto.notes,
        website: dto.website,
        linkedin: dto.linkedin,
        timezone: dto.timezone,
        customFields: customFieldsResult.values as Prisma.InputJsonValue,
        tagIds: tags.map((tag) => tag.id),
      },
      client,
    );

    const response = ContactResponseDto.fromEntity(contact);
    if (options?.emitEvents !== false) {
      await this.emitWorkflowEvent(organizationId, createdById, response);
    }
    return response;
  }

  async findOne(
    id: string,
    organizationId: string,
  ): Promise<ContactResponseDto> {
    const contact = await this.contactsRepository.findById(id, organizationId);
    if (!contact) {
      throw new NotFoundException(`Contact ${id} was not found.`);
    }
    return ContactResponseDto.fromEntity(contact);
  }

  async findAll(
    organizationId: string,
    query: QueryContactsDto,
  ): Promise<PaginatedContactsResponseDto> {
    const filters: ContactFilters = {
      search: query.search,
      status: query.status,
      source: query.source,
      tagNames: query.tags,
      companyId: query.companyId,
    };
    const sort: ContactSort = { field: query.sortBy, order: query.sortOrder };

    const { items, total } = await this.contactsRepository.findManyPaginated(
      organizationId,
      filters,
      sort,
      query.page,
      query.limit,
    );

    return PaginatedContactsResponseDto.build(
      items.map((item) => ContactResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  /** Used by CompaniesService for GET /companies/:id/contacts — a
   * narrower "just this company's contacts, paginated" query, distinct
   * from findAll's full search/filter/sort surface. The company itself
   * has already been existence-and-ownership-checked by the caller. */
  async findAllByCompany(
    organizationId: string,
    companyId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedContactsResponseDto> {
    const { items, total } = await this.contactsRepository.findManyPaginated(
      organizationId,
      { companyId },
      { field: 'createdAt', order: 'desc' },
      page,
      limit,
    );

    return PaginatedContactsResponseDto.build(
      items.map((item) => ContactResponseDto.fromEntity(item)),
      total,
      page,
      limit,
    );
  }

  async update(
    id: string,
    organizationId: string,
    createdById: string,
    dto: UpdateContactDto,
    options?: { client?: PrismaTransactionClient },
  ): Promise<ContactResponseDto> {
    const client = options?.client;
    const existing = await this.contactsRepository.findById(
      id,
      organizationId,
      client,
    );
    if (!existing) {
      throw new NotFoundException(`Contact ${id} was not found.`);
    }

    if (dto.email && dto.email !== existing.email) {
      await this.assertEmailAvailable(organizationId, dto.email, id, client);
    }

    if (dto.companyId && dto.companyId !== existing.companyId) {
      await this.companiesService.assertBelongsToOrganization(
        dto.companyId,
        organizationId,
      );
    }

    let tagIds: string[] | undefined;
    if (dto.tags !== undefined) {
      const tags = await this.tagsRepository.findOrCreateMany(
        organizationId,
        createdById,
        dto.tags,
        client,
      );
      tagIds = tags.map((tag) => tag.id);
    }

    let customFields: Prisma.InputJsonValue | undefined;
    if (dto.customFields !== undefined) {
      // `{ partial: true }` — see CustomFieldValidator's doc comment:
      // only the keys actually present in this PATCH are checked, so a
      // pre-existing Contact never fails validation over an unrelated
      // required field it simply predates.
      const result = await this.customFieldValidator.validateCustomFields(
        organizationId,
        'CONTACT',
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

    const updated = await this.contactsRepository.update(
      id,
      {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        companyId: dto.companyId,
        jobTitle: dto.jobTitle,
        status: dto.status,
        source: dto.source,
        notes: dto.notes,
        website: dto.website,
        linkedin: dto.linkedin,
        timezone: dto.timezone,
        customFields,
        tagIds,
      },
      client,
    );

    return ContactResponseDto.fromEntity(updated);
  }

  async remove(
    id: string,
    organizationId: string,
    options?: { client?: PrismaTransactionClient },
  ): Promise<void> {
    const client = options?.client;
    const existing = await this.contactsRepository.findById(
      id,
      organizationId,
      client,
    );
    if (!existing) {
      throw new NotFoundException(`Contact ${id} was not found.`);
    }
    await this.contactsRepository.softDelete(id, client);
  }

  /** Used by MergeService (Sprint 18) when merging two Companies —
   * every Contact whose `companyId` points at the Company being merged
   * away gets repointed at the surviving Company, inside the same
   * transaction. A bulk reassignment, not a business-rule write (no
   * dedup check, no tag resolution, no workflow event) — see
   * `ContactsRepository.reassignCompany`. */
  async reassignCompanyReferences(
    organizationId: string,
    sourceCompanyId: string,
    targetCompanyId: string,
    client: PrismaTransactionClient,
  ): Promise<void> {
    await this.contactsRepository.reassignCompany(
      organizationId,
      sourceCompanyId,
      targetCompanyId,
      client,
    );
  }

  /** Used by ActivitiesService (Sprint 4) to verify a client-supplied
   * `contactId` actually belongs to the caller's Organization before an
   * Activity is ever linked to it — same posture as
   * CompaniesService.assertBelongsToOrganization for `companyId`. */
  async assertBelongsToOrganization(
    contactId: string,
    organizationId: string,
  ): Promise<void> {
    const contact = await this.contactsRepository.findById(
      contactId,
      organizationId,
    );
    if (!contact) {
      throw new NotFoundException(
        `Contact ${contactId} was not found in this organization.`,
      );
    }
  }

  /** Used by EmailLinkingService (Sprint 13) to find the Contact an
   * incoming/outgoing email address belongs to, without creating one —
   * "never duplicate contacts" per the Email Integration brief. Returns
   * only the id: the caller doesn't need the full Contact shape, and this
   * keeps the cross-module surface minimal, same posture as
   * assertBelongsToOrganization. */
  async findIdByEmailAddress(
    organizationId: string,
    email: string,
  ): Promise<string | null> {
    const contact = await this.contactsRepository.findByEmail(
      organizationId,
      email,
    );
    return contact?.id ?? null;
  }

  private async assertEmailAvailable(
    organizationId: string,
    email: string,
    excludeContactId?: string,
    client?: PrismaTransactionClient,
  ): Promise<void> {
    const existing = await this.contactsRepository.findByEmail(
      organizationId,
      email,
      excludeContactId,
      client,
    );
    if (existing) {
      throw new ConflictException(
        `A contact with email "${email}" already exists in this organization.`,
      );
    }
  }

  /** Never allowed to throw back into the caller — same "automation
   * failures must never break the CRM" posture as DealsService's
   * identically-shaped method. */
  private async emitWorkflowEvent(
    organizationId: string,
    triggeredById: string,
    contact: ContactResponseDto,
  ): Promise<void> {
    const entity: WorkflowEventEntity = {
      contactId: contact.id,
      contactName: `${contact.firstName} ${contact.lastName}`,
      contactJobTitle: contact.jobTitle,
      contactStatus: contact.status,
      contactSource: contact.source ?? undefined,
      companyId: contact.companyId ?? undefined,
      companyName: contact.company?.name,
      companyIndustry: contact.company?.industry ?? undefined,
    };
    try {
      await this.eventEmitter.emitAsync('CONTACT_CREATED', {
        organizationId,
        triggeredById,
        event: 'CONTACT_CREATED',
        entity,
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }
}
