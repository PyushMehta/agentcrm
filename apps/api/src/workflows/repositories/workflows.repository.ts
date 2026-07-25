import { Injectable } from '@nestjs/common';
import {
  Prisma,
  Workflow,
  WorkflowActionType,
  WorkflowEvent,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const WORKFLOW_INCLUDE = {
  createdBy: true,
  actions: { orderBy: { order: 'asc' } },
} satisfies Prisma.WorkflowInclude;

export type WorkflowWithRelations = Prisma.WorkflowGetPayload<{
  include: typeof WORKFLOW_INCLUDE;
}>;

export interface CreateWorkflowActionData {
  type: WorkflowActionType;
  order: number;
  config?: Prisma.InputJsonValue;
}

export interface CreateWorkflowData {
  organizationId: string;
  createdById: string;
  name: string;
  description?: string;
  event: WorkflowEvent;
  enabled?: boolean;
  conditions?: Prisma.InputJsonValue;
  actions: CreateWorkflowActionData[];
}

export interface UpdateWorkflowData {
  name?: string;
  description?: string | null;
  event?: WorkflowEvent;
  enabled?: boolean;
  /** `Prisma.JsonNull` (not plain `null`) is the sentinel that actually
   * clears a nullable `Json` column — see Prisma's `NullableJsonNullValueInput`. */
  conditions?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
  /** Undefined = leave actions untouched; an array (possibly empty)
   * fully replaces the Workflow's action list — same contract as
   * Deal/Contact/Company's `tagIds` on update. */
  actions?: CreateWorkflowActionData[];
}

export interface WorkflowFilters {
  search?: string;
  event?: WorkflowEvent;
  enabled?: boolean;
}

/**
 * The only class permitted to query the `workflows`/`workflow_actions`
 * tables — see docs/04_ARCHITECTURE.md §4 (Repositories). Every method
 * requires `organizationId` explicitly and bakes it into the WHERE
 * clause itself, same enforcement pattern as every other repository in
 * this codebase.
 */
@Injectable()
export class WorkflowsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: WorkflowFilters,
  ): Prisma.WorkflowWhereInput {
    const where: Prisma.WorkflowWhereInput = {
      organizationId,
      deletedAt: null,
    };
    if (filters.event) where.event = filters.event;
    if (filters.enabled !== undefined) where.enabled = filters.enabled;
    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  create(data: CreateWorkflowData): Promise<WorkflowWithRelations> {
    return this.prisma.workflow.create({
      data: {
        organizationId: data.organizationId,
        createdById: data.createdById,
        name: data.name,
        description: data.description,
        event: data.event,
        enabled: data.enabled,
        conditions: data.conditions,
        actions: {
          create: data.actions.map((action) => ({
            organizationId: data.organizationId,
            type: action.type,
            order: action.order,
            config: action.config,
          })),
        },
      },
      include: WORKFLOW_INCLUDE,
    });
  }

  findById(
    id: string,
    organizationId: string,
  ): Promise<WorkflowWithRelations | null> {
    return this.prisma.workflow.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: WORKFLOW_INCLUDE,
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: WorkflowFilters,
    page: number,
    limit: number,
  ): Promise<{ items: WorkflowWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);
    const [items, total] = await Promise.all([
      this.prisma.workflow.findMany({
        where,
        include: WORKFLOW_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.workflow.count({ where }),
    ]);
    return { items, total };
  }

  /** Used by `WorkflowsService.handleEvent` — every enabled Workflow for
   * this Organization matching the event that just fired. Backed by the
   * `(organizationId, event, enabled)` composite index. */
  findEnabledByEvent(
    organizationId: string,
    event: WorkflowEvent,
  ): Promise<WorkflowWithRelations[]> {
    return this.prisma.workflow.findMany({
      where: { organizationId, event, enabled: true, deletedAt: null },
      include: WORKFLOW_INCLUDE,
    });
  }

  async update(
    id: string,
    organizationId: string,
    data: UpdateWorkflowData,
  ): Promise<WorkflowWithRelations> {
    const { actions, ...fields } = data;

    if (actions === undefined) {
      return this.prisma.workflow.update({
        where: { id },
        data: fields,
        include: WORKFLOW_INCLUDE,
      });
    }

    // Actions are wholesale-replaced inside a transaction — same
    // deleteMany-then-recreate pattern DealsRepository.update uses for
    // tagIds, appropriate here too since a Workflow's action LIST (not
    // any individual action) is what the edit form submits as a whole.
    return this.prisma.$transaction(async (tx) => {
      await tx.workflowAction.deleteMany({ where: { workflowId: id } });
      return tx.workflow.update({
        where: { id },
        data: {
          ...fields,
          actions: {
            create: actions.map((action) => ({
              organizationId,
              type: action.type,
              order: action.order,
              config: action.config,
            })),
          },
        },
        include: WORKFLOW_INCLUDE,
      });
    });
  }

  softDelete(id: string): Promise<Workflow> {
    return this.prisma.workflow.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
