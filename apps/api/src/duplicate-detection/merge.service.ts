import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  MergeableRecord,
  MergeEntityType,
  MergeFieldDiff,
  MergePreviewResult,
  MergeStrategy,
} from '@agentcrm/types';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';
import { ContactsService } from '../contacts/contacts.service';
import { CompaniesService } from '../companies/companies.service';
import { DealsService } from '../deals/deals.service';
import { ActivitiesService } from '../activities/activities.service';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MergeHistoryRepository } from './repositories/merge-history.repository';
import { MergeRequestDto } from './dto/merge-request.dto';
import {
  MergeExecuteResponseDto,
  MergePreviewResponseDto,
} from './dto/merge-response.dto';
import { QueryMergeHistoryDto } from './dto/query-merge-history.dto';
import { MergeHistoryResponseDto } from './dto/merge-history.dto';
import { PaginatedMergeHistoryResponseDto } from './dto/paginated-merge-history-response.dto';
import {
  mergeCustomFieldValues,
  mergeTagLists,
  resolveFieldWinner,
} from './utils/field-merge-strategy.util';

// Every write a merge makes — reassigning references across up to 5
// tables, soft-deleting source, updating target, writing the audit row
// — happens inside this one transaction. Prisma's 5s default is
// comfortable for one Contact but not guaranteed for a Company/Deal
// merge with hundreds of related Activities/EmailMessages to
// reassign; 30s is generous without being unbounded — same reasoning
// as Sprint 16's IMPORT_TRANSACTION_TIMEOUT_MS.
const MERGE_TRANSACTION_TIMEOUT_MS = 30_000;

// The fields each entity type's merge strategy can pick a winner for —
// deliberately the same field lists CreateContactDto/CreateCompanyDto/
// CreateDealDto accept (minus anything server-derived: a Deal's
// pipelineId/stageId/status/wonAt/lostAt are never touched by a merge,
// exactly as `UpdateDealDto` already excludes pipelineId/stageId from
// every other PATCH).
const MERGEABLE_FIELDS: Record<MergeEntityType, string[]> = {
  CONTACT: [
    'firstName',
    'lastName',
    'email',
    'phone',
    'companyId',
    'jobTitle',
    'status',
    'source',
    'notes',
    'website',
    'linkedin',
    'timezone',
  ],
  COMPANY: [
    'name',
    'legalName',
    'website',
    'domain',
    'email',
    'phone',
    'industry',
    'employeeCount',
    'annualRevenue',
    'description',
    'linkedin',
    'twitter',
    'addressLine1',
    'addressLine2',
    'city',
    'state',
    'country',
    'postalCode',
    'timezone',
    'notes',
  ],
  DEAL: [
    'companyId',
    'primaryContactId',
    'ownerId',
    'name',
    'description',
    'value',
    'currency',
    'probability',
    'expectedCloseDate',
    'priority',
  ],
};

// `Company.annualRevenue`/`Deal.value` are BigInt in Postgres, so the
// wire shape (what `fieldsAffected`/`mergedRecord` show) is a decimal
// STRING (see companies.ts/deals.ts's own note on this) — but
// `UpdateCompanyDto`/`UpdateDealDto` accept a plain `number`, same as
// every other caller building one of these DTOs. This is the one
// coercion needed when turning a winning wire VALUE into something
// `CompaniesService.update`/`DealsService.update` will accept.
const NUMERIC_STRING_FIELDS = new Set(['annualRevenue', 'value']);

/**
 * Owns the one write path this feature has: preview (read-only) and
 * execute (transactional). `executeMerge` never partially merges — see
 * README.md "Duplicate Detection & Merge §Why merge is immutable, not
 * reversible" for the full reasoning; briefly, once source is
 * soft-deleted and every reference reassigned inside one
 * `prisma.$transaction()`, there is no natural "undo" that wouldn't
 * itself risk creating a second, different inconsistency — the
 * `MergeHistory` audit row is the recovery mechanism, not a reversible
 * operation.
 *
 * Order of operations inside the transaction matters and is
 * deliberate: (1) reassign every cross-entity reference, (2)
 * soft-delete SOURCE, (3) THEN write the merge's winning field values
 * onto TARGET. Step 2 before step 3 is not arbitrary — if the merge
 * strategy chooses SOURCE's email/domain as the winning value for
 * TARGET, `ContactsService.update`/`CompaniesService.update`'s own
 * dedup check (`assertEmailAvailable`/`assertDomainAvailable`, both
 * already `deletedAt: null`-scoped) would otherwise see SOURCE itself
 * still holding that exact value and falsely reject the merge as a
 * conflict with a record that's about to disappear anyway. Soft-
 * deleting source first removes it from that check's search space
 * before target's write ever runs.
 */
@Injectable()
export class MergeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contactsService: ContactsService,
    private readonly companiesService: CompaniesService,
    private readonly dealsService: DealsService,
    private readonly activitiesService: ActivitiesService,
    private readonly emailService: EmailService,
    private readonly notificationsService: NotificationsService,
    private readonly mergeHistoryRepository: MergeHistoryRepository,
  ) {}

  async previewMerge(
    organizationId: string,
    dto: MergeRequestDto,
  ): Promise<MergePreviewResponseDto> {
    const { sourceRecord, targetRecord } = await this.fetchPair(
      organizationId,
      dto.entityType,
      dto.sourceId,
      dto.targetId,
    );
    const fieldsAffected = this.computeFieldsAffected(
      dto.entityType,
      sourceRecord,
      targetRecord,
      dto.mergeStrategy,
    );
    const mergedRecord = this.buildPreviewRecord(
      sourceRecord,
      targetRecord,
      fieldsAffected,
      dto.mergeStrategy,
    );
    const relatedRecordsImpact = await this.countImpact(
      organizationId,
      dto.entityType,
      dto.sourceId,
    );

    return MergePreviewResponseDto.build({
      sourceId: dto.sourceId,
      targetId: dto.targetId,
      sourceRecord,
      targetRecord,
      mergedRecord,
      fieldsAffected,
      relatedRecordsImpact,
    });
  }

  async executeMerge(
    organizationId: string,
    userId: string,
    dto: MergeRequestDto,
  ): Promise<MergeExecuteResponseDto> {
    const { sourceRecord, targetRecord } = await this.fetchPair(
      organizationId,
      dto.entityType,
      dto.sourceId,
      dto.targetId,
    );
    const fieldsAffected = this.computeFieldsAffected(
      dto.entityType,
      sourceRecord,
      targetRecord,
      dto.mergeStrategy,
    );
    const updatePayload = this.buildUpdatePayload(
      sourceRecord,
      targetRecord,
      fieldsAffected,
      dto.mergeStrategy,
    );

    try {
      const mergeHistory = await this.prisma.$transaction(
        async (tx) => {
          await this.reassignAllReferences(
            organizationId,
            dto.entityType,
            dto.sourceId,
            dto.targetId,
            tx,
          );
          await this.removeSource(
            dto.entityType,
            dto.sourceId,
            organizationId,
            tx,
          );
          await this.applyToTarget(
            dto.entityType,
            dto.targetId,
            organizationId,
            userId,
            updatePayload,
            tx,
          );

          return this.mergeHistoryRepository.create(
            {
              organizationId,
              entityType: dto.entityType,
              sourceId: dto.sourceId,
              targetId: dto.targetId,
              mergedById: userId,
              fieldsKept: fieldsAffected as unknown as Prisma.InputJsonValue,
              status: 'SUCCESS',
            },
            tx,
          );
        },
        { timeout: MERGE_TRANSACTION_TIMEOUT_MS },
      );

      return MergeExecuteResponseDto.build({
        mergeHistoryId: mergeHistory.id,
        sourceId: dto.sourceId,
        targetId: dto.targetId,
        status: 'SUCCESS',
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown error.';
      // Written OUTSIDE the failed transaction (no `client` passed —
      // defaults to the plain, un-transacted PrismaService) — the
      // transaction above already rolled back, so this is a fresh
      // write, not a continuation of it. See MergeHistoryRepository's
      // doc comment.
      const failedRow = await this.mergeHistoryRepository.create({
        organizationId,
        entityType: dto.entityType,
        sourceId: dto.sourceId,
        targetId: dto.targetId,
        mergedById: userId,
        fieldsKept: fieldsAffected as unknown as Prisma.InputJsonValue,
        status: 'FAILED',
        error: reason,
      });
      throw new UnprocessableEntityException({
        message: 'Merge failed and was rolled back. No records were changed.',
        reason,
        mergeHistoryId: failedRow.id,
      });
    }
  }

  async getHistory(
    organizationId: string,
    query: QueryMergeHistoryDto,
  ): Promise<PaginatedMergeHistoryResponseDto> {
    const { items, total } =
      await this.mergeHistoryRepository.findManyPaginated(
        organizationId,
        query.entityType,
        query.page,
        query.limit,
      );
    return PaginatedMergeHistoryResponseDto.build(
      items.map((item) => MergeHistoryResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async getHistoryDetail(
    id: string,
    organizationId: string,
  ): Promise<MergeHistoryResponseDto> {
    const record = await this.mergeHistoryRepository.findById(
      id,
      organizationId,
    );
    if (!record) {
      throw new NotFoundException(`Merge history record ${id} was not found.`);
    }
    return MergeHistoryResponseDto.fromEntity(record);
  }

  private async fetchPair(
    organizationId: string,
    entityType: MergeEntityType,
    sourceId: string,
    targetId: string,
  ): Promise<{ sourceRecord: MergeableRecord; targetRecord: MergeableRecord }> {
    if (sourceId === targetId) {
      throw new BadRequestException(
        'sourceId and targetId must refer to different records.',
      );
    }
    const [sourceRecord, targetRecord] = await Promise.all([
      this.fetchOne(organizationId, entityType, sourceId),
      this.fetchOne(organizationId, entityType, targetId),
    ]);
    return { sourceRecord, targetRecord };
  }

  private fetchOne(
    organizationId: string,
    entityType: MergeEntityType,
    id: string,
  ): Promise<MergeableRecord> {
    if (entityType === 'CONTACT') {
      return this.contactsService.findOne(id, organizationId);
    }
    if (entityType === 'COMPANY') {
      return this.companiesService.findOne(id, organizationId);
    }
    return this.dealsService.findOne(id, organizationId);
  }

  private computeFieldsAffected(
    entityType: MergeEntityType,
    source: MergeableRecord,
    target: MergeableRecord,
    strategy?: MergeStrategy,
  ): Record<string, MergeFieldDiff> {
    const diffs: Record<string, MergeFieldDiff> = {};
    const sourceAny = source as unknown as Record<string, unknown>;
    const targetAny = target as unknown as Record<string, unknown>;

    for (const field of MERGEABLE_FIELDS[entityType]) {
      const sourceValue = sourceAny[field];
      const targetValue = targetAny[field];
      if (JSON.stringify(sourceValue) === JSON.stringify(targetValue)) continue;
      diffs[field] = resolveFieldWinner(
        field,
        sourceValue,
        targetValue,
        strategy,
      );
    }

    const sourceTags = (source as unknown as { tags: string[] }).tags;
    const targetTags = (target as unknown as { tags: string[] }).tags;
    const mergedTags = mergeTagLists(
      sourceTags,
      targetTags,
      strategy?.tags ?? 'union',
    );
    if (!sameStringSet(mergedTags, targetTags)) {
      // No clean binary "winner" when the outcome is a UNION of both
      // sides — `winner: 'target'` here is an informational label only
      // (the tags end up attached to whichever record IS target); the
      // real combined value lives in `mergedRecord.tags`, not in this
      // diff entry.
      diffs.tags = { source: sourceTags, target: targetTags, winner: 'target' };
    }

    const mergedCustomFields = mergeCustomFieldValues(
      source.customFields,
      target.customFields,
      strategy?.customFields ?? 'merge',
    );
    if (
      JSON.stringify(mergedCustomFields) !==
      JSON.stringify(target.customFields ?? {})
    ) {
      diffs.customFields = {
        source: source.customFields,
        target: target.customFields,
        winner: 'target',
      };
    }

    return diffs;
  }

  private buildPreviewRecord(
    source: MergeableRecord,
    target: MergeableRecord,
    diffs: Record<string, MergeFieldDiff>,
    strategy?: MergeStrategy,
  ): MergeableRecord {
    const merged: Record<string, unknown> = {
      ...(target as unknown as Record<string, unknown>),
    };
    for (const [field, diff] of Object.entries(diffs)) {
      if (field === 'tags') {
        merged.tags = mergeTagLists(
          (source as unknown as { tags: string[] }).tags,
          (target as unknown as { tags: string[] }).tags,
          strategy?.tags ?? 'union',
        );
        continue;
      }
      if (field === 'customFields') {
        merged.customFields = mergeCustomFieldValues(
          source.customFields,
          target.customFields,
          strategy?.customFields ?? 'merge',
        );
        continue;
      }
      merged[field] = diff.winner === 'source' ? diff.source : diff.target;
    }
    return merged as unknown as MergeableRecord;
  }

  /** Same winning values as `buildPreviewRecord`, reshaped into a
   * plain `{ field: value }` PATCH payload — undefined/absent keys
   * mean "target already wins, don't touch this field," matching
   * `ContactsService.update`'s existing PATCH semantics exactly. */
  private buildUpdatePayload(
    source: MergeableRecord,
    target: MergeableRecord,
    diffs: Record<string, MergeFieldDiff>,
    strategy?: MergeStrategy,
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    for (const [field, diff] of Object.entries(diffs)) {
      if (field === 'tags') {
        payload.tags = mergeTagLists(
          (source as unknown as { tags: string[] }).tags,
          (target as unknown as { tags: string[] }).tags,
          strategy?.tags ?? 'union',
        );
        continue;
      }
      if (field === 'customFields') {
        payload.customFields = mergeCustomFieldValues(
          source.customFields,
          target.customFields,
          strategy?.customFields ?? 'merge',
        );
        continue;
      }
      const value = diff.winner === 'source' ? diff.source : diff.target;
      payload[field] =
        NUMERIC_STRING_FIELDS.has(field) && typeof value === 'string'
          ? Number(value)
          : value;
    }
    return payload;
  }

  /** `payload` is deliberately typed `Record<string, unknown>` rather
   * than `UpdateContactDto | UpdateCompanyDto | UpdateDealDto` — it's
   * built dynamically from whichever fields actually changed (see
   * `buildUpdatePayload`), and passes through to `*Service.update()`
   * without a cast because every field on those DTOs is optional
   * (`PartialType`), the same "call the real Service internally with a
   * plain object, skip the HTTP `ValidationPipe`" pattern Sprint 16's
   * `ImportService` already established. */
  private async applyToTarget(
    entityType: MergeEntityType,
    targetId: string,
    organizationId: string,
    userId: string,
    payload: Record<string, unknown>,
    client: PrismaTransactionClient,
  ): Promise<void> {
    if (Object.keys(payload).length === 0) return; // target already wins every field
    if (entityType === 'CONTACT') {
      await this.contactsService.update(
        targetId,
        organizationId,
        userId,
        payload,
        { client },
      );
    } else if (entityType === 'COMPANY') {
      await this.companiesService.update(
        targetId,
        organizationId,
        userId,
        payload,
        { client },
      );
    } else {
      await this.dealsService.update(
        targetId,
        organizationId,
        userId,
        payload,
        { client, emitEvents: false },
      );
    }
  }

  private async removeSource(
    entityType: MergeEntityType,
    sourceId: string,
    organizationId: string,
    client: PrismaTransactionClient,
  ): Promise<void> {
    if (entityType === 'CONTACT') {
      await this.contactsService.remove(sourceId, organizationId, { client });
    } else if (entityType === 'COMPANY') {
      await this.companiesService.remove(sourceId, organizationId, { client });
    } else {
      await this.dealsService.remove(sourceId, organizationId, { client });
    }
  }

  private async reassignAllReferences(
    organizationId: string,
    entityType: MergeEntityType,
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient,
  ): Promise<void> {
    await this.activitiesService.reassignEntityReferences(
      organizationId,
      entityType,
      sourceId,
      targetId,
      client,
    );
    await this.notificationsService.reassignEntityReferences(
      organizationId,
      entityType.toLowerCase() as 'contact' | 'company' | 'deal',
      sourceId,
      targetId,
      client,
    );

    if (entityType === 'CONTACT' || entityType === 'COMPANY') {
      await this.dealsService.reassignEntityReferences(
        organizationId,
        entityType,
        sourceId,
        targetId,
        client,
      );
      await this.emailService.reassignEntityReferences(
        organizationId,
        entityType,
        sourceId,
        targetId,
        client,
      );
    }
    if (entityType === 'COMPANY') {
      await this.contactsService.reassignCompanyReferences(
        organizationId,
        sourceId,
        targetId,
        client,
      );
    }
    // DEAL merges: only Activity.dealId and Notification apply — no
    // Contact/Company/EmailMessage column references a Deal by FK in
    // this schema (see README.md "Duplicate Detection & Merge §What
    // doesn't get reassigned, and why").
  }

  private async countImpact(
    organizationId: string,
    entityType: MergeEntityType,
    sourceId: string,
  ): Promise<MergePreviewResult['relatedRecordsImpact']> {
    const activitiesAffected =
      await this.activitiesService.countEntityReferences(
        organizationId,
        entityType,
        sourceId,
      );
    const notificationsAffected =
      await this.notificationsService.countEntityReferences(
        organizationId,
        entityType.toLowerCase() as 'contact' | 'company' | 'deal',
        sourceId,
      );

    let dealsAffected = 0;
    let emailMessagesAffected = 0;
    if (entityType === 'CONTACT' || entityType === 'COMPANY') {
      dealsAffected = await this.dealsService.countEntityReferences(
        organizationId,
        entityType,
        sourceId,
      );
      emailMessagesAffected = await this.emailService.countEntityReferences(
        organizationId,
        entityType,
        sourceId,
      );
    }

    return {
      activitiesAffected,
      dealsAffected,
      emailMessagesAffected,
      notificationsAffected,
    };
  }
}

function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((value, index) => value === sortedB[index]);
}
