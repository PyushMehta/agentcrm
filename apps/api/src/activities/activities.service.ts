import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PrismaTransactionClient } from '../prisma/prisma.service';
import {
  ActivitiesRepository,
  ActivityFilters,
  ActivitySort,
} from './activities.repository';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { QueryActivitiesDto } from './dto/query-activities.dto';
import { QueryTimelineDto } from './dto/query-timeline.dto';
import { ActivityResponseDto } from './dto/activity-response.dto';
import { PaginatedActivitiesResponseDto } from './dto/paginated-activities-response.dto';
import { ContactsService } from '../contacts/contacts.service';
import { CompaniesService } from '../companies/companies.service';
import { DealsService } from '../deals/deals.service';
import { MembershipsService } from '../organizations/memberships.service';

/**
 * Owns Activity business rules: existence/ownership checks on every
 * foreign key a client can supply (contactId, companyId, dealId,
 * parentActivityId, mentionUserIds), pin/unpin, and response shaping.
 * Every method takes `organizationId` explicitly and passes it straight
 * through to the Repository — identical enforcement pattern to Sprint
 * 2/3's ContactsService/CompaniesService. See docs/AUTHENTICATION.md §8
 * and docs/02_DATABASE.md §4.
 *
 * No `forwardRef()` is needed here, unlike Contacts↔Companies or
 * Deals↔Pipelines: this is a one-directional dependency (Activities
 * reads from Contacts/Companies/Deals/Organizations to validate foreign
 * keys) — none of those modules need anything back from
 * ActivitiesModule, so there's no cycle to break.
 */
@Injectable()
export class ActivitiesService {
  constructor(
    private readonly activitiesRepository: ActivitiesRepository,
    private readonly contactsService: ContactsService,
    private readonly companiesService: CompaniesService,
    private readonly dealsService: DealsService,
    private readonly membershipsService: MembershipsService,
  ) {}

  async create(
    organizationId: string,
    createdById: string,
    dto: CreateActivityDto,
  ): Promise<ActivityResponseDto> {
    if (dto.contactId) {
      await this.contactsService.assertBelongsToOrganization(
        dto.contactId,
        organizationId,
      );
    }
    if (dto.companyId) {
      await this.companiesService.assertBelongsToOrganization(
        dto.companyId,
        organizationId,
      );
    }
    if (dto.dealId) {
      await this.dealsService.assertBelongsToOrganization(
        dto.dealId,
        organizationId,
      );
    }
    if (dto.parentActivityId) {
      await this.assertBelongsToOrganization(
        dto.parentActivityId,
        organizationId,
      );
    }
    if (dto.mentionUserIds && dto.mentionUserIds.length > 0) {
      await this.assertMentionsBelongToOrganization(
        dto.mentionUserIds,
        organizationId,
      );
    }

    const activity = await this.activitiesRepository.create({
      organizationId,
      createdById,
      contactId: dto.contactId,
      companyId: dto.companyId,
      dealId: dto.dealId,
      parentActivityId: dto.parentActivityId,
      title: dto.title,
      content: dto.content,
      type: dto.type,
      status: dto.status,
      visibility: dto.visibility,
      pinned: dto.pinned,
      // Cast needed because class-validator's @IsObject() only proves
      // "is an object," not the exact structural shape Prisma's
      // InputJsonValue union expects — see the Activity model's metadata
      // comment for what this field is actually for.
      metadata: dto.metadata as Prisma.InputJsonValue | undefined,
      occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : undefined,
      mentionUserIds: dto.mentionUserIds ?? [],
    });

    return ActivityResponseDto.fromEntity(activity);
  }

  async findOne(
    id: string,
    organizationId: string,
  ): Promise<ActivityResponseDto> {
    const activity = await this.activitiesRepository.findById(
      id,
      organizationId,
    );
    if (!activity) {
      throw new NotFoundException(`Activity ${id} was not found.`);
    }
    return ActivityResponseDto.fromEntity(activity);
  }

  async findAll(
    organizationId: string,
    query: QueryActivitiesDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    const filters: ActivityFilters = {
      search: query.search,
      type: query.type,
      status: query.status,
      visibility: query.visibility,
      pinned: query.pinned,
      contactId: query.contactId,
      companyId: query.companyId,
      dealId: query.dealId,
      createdById: query.createdById,
      parentActivityId: query.parentActivityId,
      occurredFrom: query.occurredFrom
        ? new Date(query.occurredFrom)
        : undefined,
      occurredTo: query.occurredTo ? new Date(query.occurredTo) : undefined,
    };
    const sort: ActivitySort = { field: query.sortBy, order: query.sortOrder };

    const { items, total } = await this.activitiesRepository.findManyPaginated(
      organizationId,
      filters,
      sort,
      query.page,
      query.limit,
    );

    return PaginatedActivitiesResponseDto.build(
      items.map((item) => ActivityResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  /** Used by TimelineController for GET /contacts/:id/timeline — 404s on
   * a foreign/nonexistent Contact before ever touching Activities, same
   * "don't leak existence across tenants" posture as
   * CompaniesService.getContacts. */
  async getContactTimeline(
    contactId: string,
    organizationId: string,
    query: QueryTimelineDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    await this.contactsService.assertBelongsToOrganization(
      contactId,
      organizationId,
    );
    return this.getTimeline(organizationId, { contactId }, query);
  }

  /** Used by TimelineController for GET /companies/:id/timeline. */
  async getCompanyTimeline(
    companyId: string,
    organizationId: string,
    query: QueryTimelineDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    await this.companiesService.assertBelongsToOrganization(
      companyId,
      organizationId,
    );
    return this.getTimeline(organizationId, { companyId }, query);
  }

  /** Used by TimelineController for GET /deals/:id/timeline — the
   * concrete payoff of Sprint 5 extending Activity with `dealId` instead
   * of building a separate "DealActivity" table (see
   * prisma/schema.prisma's Activity.dealId comment): a Deal gets a full
   * Timeline for free from the module that already builds one. */
  async getDealTimeline(
    dealId: string,
    organizationId: string,
    query: QueryTimelineDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    await this.dealsService.assertBelongsToOrganization(dealId, organizationId);
    return this.getTimeline(organizationId, { dealId }, query);
  }

  private async getTimeline(
    organizationId: string,
    scope: { contactId?: string; companyId?: string; dealId?: string },
    query: QueryTimelineDto,
  ): Promise<PaginatedActivitiesResponseDto> {
    const filters: ActivityFilters = {
      ...scope,
      type: query.type,
      createdById: query.createdById,
      pinned: query.pinned,
      occurredFrom: query.occurredFrom
        ? new Date(query.occurredFrom)
        : undefined,
      occurredTo: query.occurredTo ? new Date(query.occurredTo) : undefined,
    };

    const { items, total } = await this.activitiesRepository.findManyPaginated(
      organizationId,
      filters,
      { field: 'occurredAt', order: 'desc' },
      query.page,
      query.limit,
    );

    return PaginatedActivitiesResponseDto.build(
      items.map((item) => ActivityResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateActivityDto,
  ): Promise<ActivityResponseDto> {
    const existing = await this.activitiesRepository.findById(
      id,
      organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Activity ${id} was not found.`);
    }

    if (dto.contactId && dto.contactId !== existing.contactId) {
      await this.contactsService.assertBelongsToOrganization(
        dto.contactId,
        organizationId,
      );
    }
    if (dto.companyId && dto.companyId !== existing.companyId) {
      await this.companiesService.assertBelongsToOrganization(
        dto.companyId,
        organizationId,
      );
    }
    if (dto.dealId && dto.dealId !== existing.dealId) {
      await this.dealsService.assertBelongsToOrganization(
        dto.dealId,
        organizationId,
      );
    }
    if (
      dto.parentActivityId &&
      dto.parentActivityId !== existing.parentActivityId
    ) {
      if (dto.parentActivityId === id) {
        throw new BadRequestException('An activity cannot be its own parent.');
      }
      await this.assertBelongsToOrganization(
        dto.parentActivityId,
        organizationId,
      );
    }
    if (dto.mentionUserIds !== undefined && dto.mentionUserIds.length > 0) {
      await this.assertMentionsBelongToOrganization(
        dto.mentionUserIds,
        organizationId,
      );
    }

    const updated = await this.activitiesRepository.update(id, {
      contactId: dto.contactId,
      companyId: dto.companyId,
      dealId: dto.dealId,
      parentActivityId: dto.parentActivityId,
      title: dto.title,
      content: dto.content,
      type: dto.type,
      status: dto.status,
      visibility: dto.visibility,
      pinned: dto.pinned,
      // Cast needed because class-validator's @IsObject() only proves
      // "is an object," not the exact structural shape Prisma's
      // InputJsonValue union expects — see the Activity model's metadata
      // comment for what this field is actually for.
      metadata: dto.metadata as Prisma.InputJsonValue | undefined,
      occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : undefined,
      mentionUserIds: dto.mentionUserIds,
    });

    return ActivityResponseDto.fromEntity(updated);
  }

  async remove(id: string, organizationId: string): Promise<void> {
    const existing = await this.activitiesRepository.findById(
      id,
      organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Activity ${id} was not found.`);
    }
    await this.activitiesRepository.softDelete(id);
  }

  /** Used by MergeService (Sprint 18) — every Activity's `contactId`/
   * `companyId`/`dealId` (whichever matches `entityType`) is repointed
   * from the record being merged away to the one it's merged into. A
   * bulk reassignment, not a business-rule write — see
   * `ContactsService.reassignCompanyReferences`'s matching comment.
   * (Sprint 18's brief also names `createdById` and `@-mentions` as
   * Activity relationships a merge should touch — neither applies:
   * `createdById`/`ActivityMention.userId` both reference the CRM
   * `User` who logged/was tagged on the Activity, never the Contact/
   * Company/Deal being merged. See README.md "Duplicate Detection &
   * Merge §What doesn't get reassigned, and why.") */
  async reassignEntityReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY' | 'DEAL',
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient,
  ): Promise<void> {
    await this.activitiesRepository.reassignReferences(
      organizationId,
      entityType,
      sourceId,
      targetId,
      client,
    );
  }

  /** Used by MergeService (Sprint 18) for a merge preview's "N
   * Activities affected" count. */
  countEntityReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY' | 'DEAL',
    sourceId: string,
  ): Promise<number> {
    return this.activitiesRepository.countReferences(
      organizationId,
      entityType,
      sourceId,
    );
  }

  async pin(id: string, organizationId: string): Promise<ActivityResponseDto> {
    return this.setPinned(id, organizationId, true);
  }

  async unpin(
    id: string,
    organizationId: string,
  ): Promise<ActivityResponseDto> {
    return this.setPinned(id, organizationId, false);
  }

  private async setPinned(
    id: string,
    organizationId: string,
    pinned: boolean,
  ): Promise<ActivityResponseDto> {
    const existing = await this.activitiesRepository.findById(
      id,
      organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Activity ${id} was not found.`);
    }
    const updated = await this.activitiesRepository.setPinned(id, pinned);
    return ActivityResponseDto.fromEntity(updated);
  }

  /** Used by ContactsService/CompaniesService-style callers, and by this
   * service itself for `parentActivityId`, to verify a referenced
   * Activity actually belongs to the caller's Organization. */
  private async assertBelongsToOrganization(
    activityId: string,
    organizationId: string,
  ): Promise<void> {
    const activity = await this.activitiesRepository.findById(
      activityId,
      organizationId,
    );
    if (!activity) {
      throw new NotFoundException(
        `Activity ${activityId} was not found in this organization.`,
      );
    }
  }

  /** Every mentioned user ID must be a live member of the caller's
   * Organization — never trusted at face value just because it's shaped
   * like a UUID. No notification is sent (Notifications is out of scope
   * for this sprint); this only guards what gets recorded. */
  private async assertMentionsBelongToOrganization(
    userIds: string[],
    organizationId: string,
  ): Promise<void> {
    const uniqueIds = [...new Set(userIds)];
    const memberships = await Promise.all(
      uniqueIds.map((userId) =>
        this.membershipsService.findByUserAndOrganization(
          userId,
          organizationId,
        ),
      ),
    );
    const missing = uniqueIds.filter((_, index) => !memberships[index]);
    if (missing.length > 0) {
      throw new NotFoundException(
        `The following mentioned users were not found in this organization: ${missing.join(', ')}.`,
      );
    }
  }
}
