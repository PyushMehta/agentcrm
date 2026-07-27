import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Prisma, PipelineStage } from '@prisma/client';
import { DealsRepository, DealFilters, DealSort } from './deals.repository';
import { DealTagsRepository } from './repositories/deal-tags.repository';
import type { PrismaTransactionClient } from '../prisma/prisma.service';
import { CreateDealDto } from './dto/create-deal.dto';
import { UpdateDealDto } from './dto/update-deal.dto';
import { MoveDealDto } from './dto/move-deal.dto';
import { QueryDealsDto } from './dto/query-deals.dto';
import { QueryBoardDto } from './dto/query-board.dto';
import { DealResponseDto } from './dto/deal-response.dto';
import { PaginatedDealsResponseDto } from './dto/paginated-deals-response.dto';
import { DealBoardCardDto } from './dto/deal-board-card.dto';
import { ContactsService } from '../contacts/contacts.service';
import { CompaniesService } from '../companies/companies.service';
import { MembershipsService } from '../organizations/memberships.service';
import { PipelinesService } from '../pipelines/pipelines.service';
import { StagesService } from '../pipelines/stages.service';
import { CustomFieldValidator } from '../custom-fields/validators/custom-field.validator';
import { mergeCustomFields } from '../custom-fields/utils/merge-custom-fields.util';
import type { WorkflowEventEntity } from '../workflows/interfaces/workflow-event.interface';

interface DerivedStatusFields {
  status: 'OPEN' | 'WON' | 'LOST';
  wonAt: Date | null;
  lostAt: Date | null;
  closedReason: string | null;
}

/**
 * Owns Deal business rules: existence/ownership checks on every foreign
 * key a client can supply (pipelineId, stageId, companyId,
 * primaryContactId, ownerId), the Stage→Status derivation that keeps a
 * Deal's `status`/`wonAt`/`lostAt` in sync with the Stage it's moved
 * into, and response shaping. Every method takes `organizationId`
 * explicitly and passes it straight through to the Repository — same
 * enforcement pattern as every prior sprint's Service.
 *
 * `forwardRef(() => PipelinesService)`/`forwardRef(() => StagesService)`
 * exist because Deals and Pipelines have a genuine bidirectional
 * dependency, exactly like Sprint 3's Contacts↔Companies: a Deal needs
 * to verify its pipelineId/stageId belong to the caller's Organization
 * and look up the destination Stage's isWon/isLost flags
 * (DealsService → PipelinesService/StagesService), and a Pipeline's
 * Kanban board needs its Deals (PipelinesService → DealsService, see
 * `getBoardData` below).
 *
 * Sprint 10: `create`/`update`/`move` each emit a workflow-trigger event
 * (`DEAL_CREATED`/`DEAL_UPDATED`/`DEAL_STAGE_CHANGED`) via the globally
 * injectable `EventEmitter2`, awaited (`emitAsync`) so any matching
 * Workflow's actions finish before the request returns — see
 * README.md "Automation Workflows §Why synchronous execution." This
 * Service never imports `WorkflowsModule`/`WorkflowsService` directly —
 * see that module's class comment for why an event bus, not a direct
 * call, is what keeps this a one-directional dependency.
 */
@Injectable()
export class DealsService {
  constructor(
    private readonly dealsRepository: DealsRepository,
    private readonly dealTagsRepository: DealTagsRepository,
    private readonly contactsService: ContactsService,
    private readonly companiesService: CompaniesService,
    private readonly membershipsService: MembershipsService,
    @Inject(forwardRef(() => PipelinesService))
    private readonly pipelinesService: PipelinesService,
    @Inject(forwardRef(() => StagesService))
    private readonly stagesService: StagesService,
    private readonly customFieldValidator: CustomFieldValidator,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /** Sprint 16: `options.client`/`options.emitEvents` exist purely so
   * `ImportExecutorService` can run many `create()` calls inside one
   * shared transaction, without firing one `DEAL_CREATED` event per
   * imported row — see the matching note on `ContactsService.create`. */
  async create(
    organizationId: string,
    createdById: string,
    dto: CreateDealDto,
    options?: { client?: PrismaTransactionClient; emitEvents?: boolean },
  ): Promise<DealResponseDto> {
    const client = options?.client;

    await this.pipelinesService.assertBelongsToOrganization(
      dto.pipelineId,
      organizationId,
    );
    const stage = await this.stagesService.findValidatedStage(
      dto.stageId,
      dto.pipelineId,
      organizationId,
    );

    if (dto.companyId) {
      await this.companiesService.assertBelongsToOrganization(
        dto.companyId,
        organizationId,
      );
    }
    if (dto.primaryContactId) {
      await this.contactsService.assertBelongsToOrganization(
        dto.primaryContactId,
        organizationId,
      );
    }

    const ownerId = dto.ownerId ?? createdById;
    if (dto.ownerId) {
      await this.assertIsOrganizationMember(dto.ownerId, organizationId);
    }

    const customFieldsResult =
      await this.customFieldValidator.validateCustomFields(
        organizationId,
        'DEAL',
        dto.customFields,
      );
    if (!customFieldsResult.valid) {
      throw new BadRequestException(
        `Invalid custom fields: ${customFieldsResult.errors.map((e) => `${e.field} ${e.reason}`).join(', ')}`,
      );
    }

    const tags = await this.dealTagsRepository.findOrCreateMany(
      organizationId,
      createdById,
      dto.tags ?? [],
      client,
    );

    const derived = this.deriveStatusFields(stage);

    const deal = await this.dealsRepository.create(
      {
        organizationId,
        createdById,
        pipelineId: dto.pipelineId,
        stageId: dto.stageId,
        companyId: dto.companyId,
        primaryContactId: dto.primaryContactId,
        ownerId,
        name: dto.name,
        description: dto.description,
        value:
          dto.value === undefined ? undefined : BigInt(Math.round(dto.value)),
        currency: dto.currency,
        probability: dto.probability,
        expectedCloseDate: dto.expectedCloseDate
          ? new Date(dto.expectedCloseDate)
          : undefined,
        priority: dto.priority,
        status: derived.status,
        wonAt: derived.wonAt ?? undefined,
        lostAt: derived.lostAt ?? undefined,
        metadata: dto.metadata as Prisma.InputJsonValue | undefined,
        customFields: customFieldsResult.values as Prisma.InputJsonValue,
        tagIds: tags.map((tag) => tag.id),
      },
      client,
    );

    const response = DealResponseDto.fromEntity(deal);
    if (options?.emitEvents !== false) {
      await this.emitWorkflowEvent(
        'DEAL_CREATED',
        organizationId,
        createdById,
        this.buildDealEventEntity(response, stage),
      );
    }
    return response;
  }

  async findOne(id: string, organizationId: string): Promise<DealResponseDto> {
    const deal = await this.dealsRepository.findById(id, organizationId);
    if (!deal) {
      throw new NotFoundException(`Deal ${id} was not found.`);
    }
    return DealResponseDto.fromEntity(deal);
  }

  async findAll(
    organizationId: string,
    query: QueryDealsDto,
  ): Promise<PaginatedDealsResponseDto> {
    const filters: DealFilters = {
      search: query.search,
      pipelineId: query.pipelineId,
      stageId: query.stageId,
      ownerId: query.ownerId,
      companyId: query.companyId,
      primaryContactId: query.primaryContactId,
      priority: query.priority,
      status: query.status,
      expectedCloseFrom: query.expectedCloseFrom
        ? new Date(query.expectedCloseFrom)
        : undefined,
      expectedCloseTo: query.expectedCloseTo
        ? new Date(query.expectedCloseTo)
        : undefined,
    };
    const sort: DealSort = { field: query.sortBy, order: query.sortOrder };

    const { items, total } = await this.dealsRepository.findManyPaginated(
      organizationId,
      filters,
      sort,
      query.page,
      query.limit,
    );

    return PaginatedDealsResponseDto.build(
      items.map((item) => DealResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  /** Used by PipelinesController's board endpoint via PipelinesService —
   * every active Deal in one Pipeline, shaped as lean board cards. See
   * DealsRepository.findAllForBoard for why this is one unpaginated
   * query grouped client-side rather than one query per Stage. */
  async getBoardData(
    organizationId: string,
    pipelineId: string,
    query: QueryBoardDto,
  ): Promise<DealBoardCardDto[]> {
    const deals = await this.dealsRepository.findAllForBoard(organizationId, {
      pipelineId,
      search: query.search,
      ownerId: query.ownerId,
      priority: query.priority,
      expectedCloseFrom: query.expectedCloseFrom
        ? new Date(query.expectedCloseFrom)
        : undefined,
      expectedCloseTo: query.expectedCloseTo
        ? new Date(query.expectedCloseTo)
        : undefined,
    });
    return deals.map((deal) => DealBoardCardDto.fromEntity(deal));
  }

  /** Sprint 18: `options.client` — see the matching note on
   * `ContactsService.update`. `options.emitEvents` (default `true`)
   * lets `MergeService` write a merge's winning field values onto the
   * target Deal without firing a `DEAL_UPDATED` event for what isn't a
   * real user-driven edit — same reasoning as `create()`'s
   * `emitEvents` option (Sprint 16). */
  async update(
    id: string,
    organizationId: string,
    userId: string,
    dto: UpdateDealDto,
    options?: { client?: PrismaTransactionClient; emitEvents?: boolean },
  ): Promise<DealResponseDto> {
    const client = options?.client;
    const existing = await this.dealsRepository.findById(
      id,
      organizationId,
      client,
    );
    if (!existing) {
      throw new NotFoundException(`Deal ${id} was not found.`);
    }

    if (dto.companyId && dto.companyId !== existing.companyId) {
      await this.companiesService.assertBelongsToOrganization(
        dto.companyId,
        organizationId,
      );
    }
    if (
      dto.primaryContactId &&
      dto.primaryContactId !== existing.primaryContactId
    ) {
      await this.contactsService.assertBelongsToOrganization(
        dto.primaryContactId,
        organizationId,
      );
    }
    if (dto.ownerId && dto.ownerId !== existing.ownerId) {
      await this.assertIsOrganizationMember(dto.ownerId, organizationId);
    }

    let tagIds: string[] | undefined;
    if (dto.tags !== undefined) {
      const tags = await this.dealTagsRepository.findOrCreateMany(
        organizationId,
        existing.createdById,
        dto.tags,
        client,
      );
      tagIds = tags.map((tag) => tag.id);
    }

    let customFields: Prisma.InputJsonValue | undefined;
    if (dto.customFields !== undefined) {
      const result = await this.customFieldValidator.validateCustomFields(
        organizationId,
        'DEAL',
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

    const updated = await this.dealsRepository.update(
      id,
      {
        companyId: dto.companyId,
        primaryContactId: dto.primaryContactId,
        ownerId: dto.ownerId,
        name: dto.name,
        description: dto.description,
        value:
          dto.value === undefined ? undefined : BigInt(Math.round(dto.value)),
        currency: dto.currency,
        probability: dto.probability,
        expectedCloseDate: dto.expectedCloseDate
          ? new Date(dto.expectedCloseDate)
          : undefined,
        priority: dto.priority,
        metadata: dto.metadata as Prisma.InputJsonValue | undefined,
        customFields,
        tagIds,
      },
      client,
    );

    const response = DealResponseDto.fromEntity(updated);
    if (options?.emitEvents !== false) {
      await this.emitWorkflowEvent(
        'DEAL_UPDATED',
        organizationId,
        userId,
        this.buildDealEventEntity(response),
      );
    }
    return response;
  }

  /** The sole path a Deal's Stage — and, derived from it, `status`/
   * `wonAt`/`lostAt` — ever changes. See prisma/schema.prisma's Deal
   * comment for why this is deliberately separate from `update()`. */
  async move(
    id: string,
    organizationId: string,
    userId: string,
    dto: MoveDealDto,
  ): Promise<DealResponseDto> {
    const existing = await this.dealsRepository.findById(id, organizationId);
    if (!existing) {
      throw new NotFoundException(`Deal ${id} was not found.`);
    }

    // A Deal's Pipeline is immutable — the destination Stage must belong
    // to the SAME Pipeline the Deal is already in.
    const stage = await this.stagesService.findValidatedStage(
      dto.stageId,
      existing.pipelineId,
      organizationId,
    );

    const derived = this.deriveStatusFields(stage, dto.closedReason);

    const updated = await this.dealsRepository.move(id, {
      stageId: dto.stageId,
      status: derived.status,
      wonAt: derived.wonAt,
      lostAt: derived.lostAt,
      closedReason: derived.closedReason,
    });

    const response = DealResponseDto.fromEntity(updated);
    await this.emitWorkflowEvent(
      'DEAL_STAGE_CHANGED',
      organizationId,
      userId,
      this.buildDealEventEntity(response, stage),
    );
    return response;
  }

  async remove(
    id: string,
    organizationId: string,
    options?: { client?: PrismaTransactionClient },
  ): Promise<void> {
    const client = options?.client;
    const existing = await this.dealsRepository.findById(
      id,
      organizationId,
      client,
    );
    if (!existing) {
      throw new NotFoundException(`Deal ${id} was not found.`);
    }
    await this.dealsRepository.softDelete(id, client);
  }

  /** Used by MergeService (Sprint 18) — a Contact merge repoints every
   * Deal's `primaryContactId`, a Company merge repoints every Deal's
   * `companyId`, from the record being merged away to the one it's
   * merged into. A bulk reassignment, not a business-rule write — see
   * `ContactsService.reassignCompanyReferences`'s matching comment. */
  async reassignEntityReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY',
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient,
  ): Promise<void> {
    await this.dealsRepository.reassignReferences(
      organizationId,
      entityType,
      sourceId,
      targetId,
      client,
    );
  }

  /** Used by MergeService (Sprint 18) for a merge preview's "N Deals
   * affected" count. */
  countEntityReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY',
    sourceId: string,
  ): Promise<number> {
    return this.dealsRepository.countReferences(
      organizationId,
      entityType,
      sourceId,
    );
  }

  /** Used by ActivitiesService (Sprint 5 extends Sprint 4's Activity
   * with `dealId` — see prisma/schema.prisma) to verify a client-
   * supplied `dealId` actually belongs to the caller's Organization
   * before an Activity is ever linked to it. Same posture as
   * ContactsService/CompaniesService's identically-named methods. */
  async assertBelongsToOrganization(
    dealId: string,
    organizationId: string,
  ): Promise<void> {
    const deal = await this.dealsRepository.findById(dealId, organizationId);
    if (!deal) {
      throw new NotFoundException(
        `Deal ${dealId} was not found in this organization.`,
      );
    }
  }

  /** A Deal's `status`/`wonAt`/`lostAt`/`closedReason` are always
   * derived from the Stage it currently sits in — never independently
   * settable — so moving a card between board columns and creating a
   * Deal directly into a Won/Lost Stage (e.g. importing historical
   * closed deals) both go through this one rule. */
  private deriveStatusFields(
    stage: PipelineStage,
    closedReason?: string,
  ): DerivedStatusFields {
    if (stage.isWon) {
      return {
        status: 'WON',
        wonAt: new Date(),
        lostAt: null,
        closedReason: null,
      };
    }
    if (stage.isLost) {
      return {
        status: 'LOST',
        wonAt: null,
        lostAt: new Date(),
        closedReason: closedReason ?? null,
      };
    }
    return { status: 'OPEN', wonAt: null, lostAt: null, closedReason: null };
  }

  private async assertIsOrganizationMember(
    userId: string,
    organizationId: string,
  ): Promise<void> {
    const membership = await this.membershipsService.findByUserAndOrganization(
      userId,
      organizationId,
    );
    if (!membership) {
      throw new NotFoundException(
        `User ${userId} was not found in this organization.`,
      );
    }
  }

  /** Builds the Sprint 10 workflow-trigger payload from data this Service
   * already has in hand — no extra fetch. `stage` (only available in
   * `create`/`move`, which already resolve it for status-derivation) adds
   * `stageName`/`isWon`/`isLost`; `update` omits them, which is fine —
   * `DEAL_UPDATED` conditions are expected to check `priority`/`status`,
   * not stage, since stage changes fire their own `DEAL_STAGE_CHANGED`
   * event. See WorkflowEventEntity's doc comment for the full rationale
   * (this is deliberately lighter than SalesAssistantService's on-demand
   * context — no `pipelineName`, no live `contactTitle` lookup). */
  private buildDealEventEntity(
    deal: DealResponseDto,
    stage?: PipelineStage,
  ): WorkflowEventEntity {
    return {
      dealId: deal.id,
      dealName: deal.name,
      ownerId: deal.ownerId,
      pipelineId: deal.pipelineId,
      stageId: deal.stageId,
      stageName: stage?.name,
      isWon: stage?.isWon,
      isLost: stage?.isLost,
      status: deal.status,
      priority: deal.priority,
      value: deal.value,
      expectedCloseDate: deal.expectedCloseDate,
      companyId: deal.companyId ?? undefined,
      companyName: deal.company?.name,
      companyIndustry: deal.company?.industry ?? undefined,
      contactId: deal.primaryContactId ?? undefined,
      contactName: deal.primaryContact
        ? `${deal.primaryContact.firstName} ${deal.primaryContact.lastName}`
        : undefined,
    };
  }

  /** Never allowed to throw back into the caller — `WorkflowsService.
   * handleEvent` (the `@OnEvent` listener on the other end) already
   * wraps its own body in try/catch, but `emitAsync` itself could
   * theoretically reject if a listener throws synchronously before
   * entering that try block, so this is defense in depth for the same
   * "automation failures must never break the CRM" rule. */
  private async emitWorkflowEvent(
    event: 'DEAL_CREATED' | 'DEAL_UPDATED' | 'DEAL_STAGE_CHANGED',
    organizationId: string,
    triggeredById: string,
    entity: WorkflowEventEntity,
  ): Promise<void> {
    try {
      await this.eventEmitter.emitAsync(event, {
        organizationId,
        triggeredById,
        event,
        entity,
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }
}
