import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { Prisma } from '@prisma/client';
import type { WorkflowExecutionResult } from '@agentcrm/types';
import {
  CreateWorkflowActionData,
  WorkflowsRepository,
} from './repositories/workflows.repository';
import { WorkflowActionExecutorService } from './workflow-action-executor.service';
import { evaluateWorkflowCondition } from './condition-evaluator.util';
import { CreateWorkflowDto } from './dto/create-workflow.dto';
import { UpdateWorkflowDto } from './dto/update-workflow.dto';
import { CreateWorkflowActionDto } from './dto/create-workflow-action.dto';
import { QueryWorkflowsDto } from './dto/query-workflows.dto';
import { TestWorkflowDto } from './dto/test-workflow.dto';
import { WorkflowResponseDto } from './dto/workflow-response.dto';
import { PaginatedWorkflowsResponseDto } from './dto/paginated-workflows-response.dto';
import type { WorkflowEventPayload } from './interfaces/workflow-event.interface';

/**
 * Owns Workflow CRUD (same enforcement pattern as every other Service in
 * this codebase — every method takes `organizationId` explicitly) *and*
 * is the one place the architecture diagram's "Business Service ↓
 * WorkflowService.handleEvent(...)" step actually lives — `handleEvent`
 * below is an `@OnEvent` listener, not a method any other Service calls
 * directly. See README.md "Automation Workflows §Why EventEmitter2, not a
 * direct service call" for why: DealsService/ContactsService/
 * CompaniesService emit an event via the (globally available)
 * `EventEmitter2` instead of injecting `WorkflowsService`, which is what
 * lets `WorkflowsModule` depend on `ActivitiesModule`/`AiModule` (needed
 * for actions to actually do anything) without reopening a module cycle
 * back through Deals/Contacts/Companies.
 */
@Injectable()
export class WorkflowsService {
  private readonly logger = new Logger(WorkflowsService.name);

  constructor(
    private readonly workflowsRepository: WorkflowsRepository,
    private readonly actionExecutor: WorkflowActionExecutorService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(
    organizationId: string,
    createdById: string,
    dto: CreateWorkflowDto,
  ): Promise<WorkflowResponseDto> {
    const workflow = await this.workflowsRepository.create({
      organizationId,
      createdById,
      name: dto.name,
      description: dto.description,
      event: dto.event,
      enabled: dto.enabled,
      conditions: buildConditionsJson(dto.condition),
      actions: buildActionsData(dto.actions),
    });
    return WorkflowResponseDto.fromEntity(workflow);
  }

  async findOne(
    id: string,
    organizationId: string,
  ): Promise<WorkflowResponseDto> {
    const workflow = await this.workflowsRepository.findById(
      id,
      organizationId,
    );
    if (!workflow) {
      throw new NotFoundException(`Workflow ${id} was not found.`);
    }
    return WorkflowResponseDto.fromEntity(workflow);
  }

  async findAll(
    organizationId: string,
    query: QueryWorkflowsDto,
  ): Promise<PaginatedWorkflowsResponseDto> {
    const { items, total } = await this.workflowsRepository.findManyPaginated(
      organizationId,
      { search: query.search, event: query.event, enabled: query.enabled },
      query.page,
      query.limit,
    );
    return PaginatedWorkflowsResponseDto.build(
      items.map((item) => WorkflowResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateWorkflowDto,
  ): Promise<WorkflowResponseDto> {
    await this.assertExists(id, organizationId);

    // `WorkflowForm` always resubmits the complete action list on save
    // (`actions` is a required field on create and, in practice, always
    // present on a real form-driven edit too — same "full current state,
    // not a sparse patch" convention every other edit form in this app
    // follows). Piggybacking on that: whenever `actions` OR `condition`
    // is present, `conditions` is fully replaced (and cleared if
    // `condition` was omitted) rather than left untouched — the only way
    // to genuinely leave `conditions` alone is a partial call that
    // touches neither (e.g. `setEnabled`'s `{enabled}`-only update).
    const isFullFormSave =
      dto.actions !== undefined || dto.condition !== undefined;

    const updated = await this.workflowsRepository.update(id, organizationId, {
      name: dto.name,
      description: dto.description,
      event: dto.event,
      enabled: dto.enabled,
      conditions: isFullFormSave
        ? (buildConditionsJson(dto.condition) ?? Prisma.JsonNull)
        : undefined,
      actions:
        dto.actions === undefined ? undefined : buildActionsData(dto.actions),
    });
    return WorkflowResponseDto.fromEntity(updated);
  }

  async remove(id: string, organizationId: string): Promise<void> {
    await this.assertExists(id, organizationId);
    await this.workflowsRepository.softDelete(id);
  }

  async setEnabled(
    id: string,
    organizationId: string,
    enabled: boolean,
  ): Promise<WorkflowResponseDto> {
    await this.assertExists(id, organizationId);
    const updated = await this.workflowsRepository.update(id, organizationId, {
      enabled,
    });
    return WorkflowResponseDto.fromEntity(updated);
  }

  /**
   * Manual test — runs ONE Workflow's actions against a synthetic (or
   * partially real) payload, deliberately bypassing the `enabled` check:
   * testing a not-yet-enabled Workflow before flipping it on is the
   * entire point of this endpoint. Every field in `dto` is optional; an
   * empty body still runs (see TestWorkflowDto's comment).
   */
  async test(
    id: string,
    organizationId: string,
    triggeredById: string,
    dto: TestWorkflowDto,
  ): Promise<WorkflowExecutionResult> {
    const workflow = await this.workflowsRepository.findById(
      id,
      organizationId,
    );
    if (!workflow) {
      throw new NotFoundException(`Workflow ${id} was not found.`);
    }

    const payload: WorkflowEventPayload = {
      organizationId,
      triggeredById,
      event: workflow.event,
      entity: {
        dealId: dto.dealId,
        dealName: dto.dealName,
        pipelineName: dto.pipelineName,
        stageName: dto.stageName,
        priority: dto.priority,
        status: dto.status,
        companyId: dto.companyId,
        companyName: dto.companyName,
        companyIndustry: dto.companyIndustry,
        contactId: dto.contactId,
        contactName: dto.contactName,
        contactStatus: dto.contactStatus,
        contactSource: dto.contactSource,
      },
    };

    const actions = await this.actionExecutor.execute(
      workflow.id,
      workflow.actions,
      payload,
    );

    return {
      workflowId: workflow.id,
      matched: true,
      executedAt: new Date().toISOString(),
      actions,
    };
  }

  /**
   * The automatic execution path — one listener for every workflow event
   * name (each equal to a `WorkflowEvent` enum value, e.g. `'DEAL_CREATED'`
   * — see WorkflowEventPayload's comment for why no separate mapping
   * table exists). Finds every ENABLED Workflow for this Organization
   * matching the event, evaluates each one's condition, and runs the
   * matching ones' actions. Wrapped in one top-level try/catch so that,
   * same as every AI-layer failure elsewhere in this codebase,
   * "automation failures must never break the CRM" — a bug here can
   * never turn a successful Deal/Contact/Company write into a failed
   * HTTP request.
   */
  // Five stacked decorators, not one `@OnEvent([...])` — an array of
  // event names, though documented, ends up registered as a single
  // comma-joined literal event name with this dependency version
  // (verified live: `EventEmitter2.eventNames()` showed one event named
  // `'DEAL_CREATED,DEAL_UPDATED,...'` instead of five, so nothing ever
  // matched a real emitted event). Stacking `@OnEvent` once per event
  // name is the documented alternative and registers five real,
  // independent listeners for the same method.
  @OnEvent('DEAL_CREATED')
  @OnEvent('DEAL_UPDATED')
  @OnEvent('DEAL_STAGE_CHANGED')
  @OnEvent('COMPANY_CREATED')
  @OnEvent('CONTACT_CREATED')
  async handleEvent(payload: WorkflowEventPayload): Promise<void> {
    try {
      const workflows = await this.workflowsRepository.findEnabledByEvent(
        payload.organizationId,
        payload.event,
      );

      for (const workflow of workflows) {
        const condition = parseStoredCondition(workflow.conditions);
        if (!evaluateWorkflowCondition(condition, payload.entity)) continue;

        const results = await this.actionExecutor.execute(
          workflow.id,
          workflow.actions,
          payload,
        );
        const succeeded = results.filter((r) => r.status === 'success').length;
        this.logger.log(
          `workflow executed id=${workflow.id} event=${payload.event} org=${payload.organizationId} actions=${results.length} succeeded=${succeeded}`,
        );
        await this.notifyWorkflowRun(
          payload.organizationId,
          workflow.createdById,
          workflow.name,
          results.length,
          succeeded,
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `handleEvent failed unexpectedly event=${payload.event} org=${payload.organizationId} error=${message}`,
      );
    }
  }

  /** Sprint 14 — one notification per Workflow run (not per Action), to
   * the Workflow's author. `WORKFLOW_FAILED` when at least one action
   * didn't succeed, `WORKFLOW_EXECUTED` when every action did — matching
   * the brief's two distinct notification sources. Never allowed to
   * throw back into the caller — same "notification failures must never
   * break a real feature" rule every other `emitWorkflowEvent`-shaped
   * method in this codebase follows. */
  private async notifyWorkflowRun(
    organizationId: string,
    createdById: string,
    workflowName: string,
    actionCount: number,
    succeededCount: number,
  ): Promise<void> {
    const event =
      succeededCount === actionCount ? 'WORKFLOW_EXECUTED' : 'WORKFLOW_FAILED';
    try {
      await this.eventEmitter.emitAsync(event, {
        organizationId,
        userId: createdById,
        event,
        context: { workflowName, actionCount },
      });
    } catch {
      // Swallowed deliberately — see this method's doc comment.
    }
  }

  private async assertExists(
    id: string,
    organizationId: string,
  ): Promise<void> {
    const existing = await this.workflowsRepository.findById(
      id,
      organizationId,
    );
    if (!existing) {
      throw new NotFoundException(`Workflow ${id} was not found.`);
    }
  }
}

function buildConditionsJson(
  condition: CreateWorkflowDto['condition'],
): Prisma.InputJsonValue | undefined {
  if (!condition) return undefined;
  return { [condition.field]: condition.value };
}

function parseStoredCondition(
  conditions: unknown,
): { field: string; value: string } | null {
  if (!conditions || typeof conditions !== 'object') return null;
  const [field, value] =
    Object.entries(conditions as Record<string, unknown>)[0] ?? [];
  if (!field || typeof value !== 'string') return null;
  return { field, value };
}

function buildActionsData(
  actions: CreateWorkflowActionDto[],
): CreateWorkflowActionData[] {
  return actions.map((action, index) => ({
    type: action.type,
    order: index,
    config:
      action.type === 'CREATE_ACTIVITY'
        ? {
            title: action.title,
            content: action.content,
            activityType: action.activityType ?? 'TASK',
          }
        : undefined,
  }));
}
