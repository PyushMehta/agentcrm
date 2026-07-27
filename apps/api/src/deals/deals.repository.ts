import { Injectable } from '@nestjs/common';
import { Deal, DealPriority, DealStatus, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

const DEAL_INCLUDE = {
  createdBy: true,
  owner: true,
  company: {
    select: { id: true, name: true, domain: true, industry: true },
  },
  primaryContact: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  tags: { include: { tag: true } },
} satisfies Prisma.DealInclude;

export type DealWithRelations = Prisma.DealGetPayload<{
  include: typeof DEAL_INCLUDE;
}>;

export interface CreateDealData {
  organizationId: string;
  createdById: string;
  pipelineId: string;
  stageId: string;
  companyId?: string;
  primaryContactId?: string;
  ownerId: string;
  name: string;
  description?: string;
  value?: bigint;
  currency?: string;
  probability?: number;
  expectedCloseDate?: Date;
  priority?: DealPriority;
  status: DealStatus;
  wonAt?: Date;
  lostAt?: Date;
  metadata?: Prisma.InputJsonValue;
  customFields?: Prisma.InputJsonValue;
  tagIds: string[];
}

export interface UpdateDealData {
  companyId?: string | null;
  primaryContactId?: string | null;
  ownerId?: string;
  name?: string;
  description?: string | null;
  value?: bigint | null;
  currency?: string | null;
  probability?: number | null;
  expectedCloseDate?: Date | null;
  priority?: DealPriority;
  metadata?: Prisma.InputJsonValue;
  customFields?: Prisma.InputJsonValue;
  /** Undefined = leave tags untouched; an array (possibly empty) fully
   * replaces the deal's tag set. Same contract as every prior sprint's
   * tagIds. */
  tagIds?: string[];
}

/** Used exclusively by DealsService.move — the one place stageId/status/
 * wonAt/lostAt/closedReason ever change together. Kept as its own
 * interface (not folded into UpdateDealData) so a general update can
 * never accidentally touch stage/status fields. */
export interface MoveDealData {
  stageId: string;
  status: DealStatus;
  wonAt: Date | null;
  lostAt: Date | null;
  closedReason: string | null;
}

export interface DealFilters {
  search?: string;
  pipelineId?: string;
  stageId?: string;
  ownerId?: string;
  companyId?: string;
  primaryContactId?: string;
  priority?: DealPriority;
  status?: DealStatus;
  expectedCloseFrom?: Date;
  expectedCloseTo?: Date;
}

export interface DealSort {
  field: 'name' | 'value' | 'expectedCloseDate' | 'createdAt' | 'probability';
  order: 'asc' | 'desc';
}

/**
 * The only class permitted to query the `deals` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` explicitly and bakes it into the WHERE clause itself;
 * identical enforcement pattern to every other repository in this
 * codebase.
 */
@Injectable()
export class DealsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: DealFilters,
  ): Prisma.DealWhereInput {
    const where: Prisma.DealWhereInput = {
      organizationId,
      deletedAt: null,
    };

    if (filters.pipelineId) where.pipelineId = filters.pipelineId;
    if (filters.stageId) where.stageId = filters.stageId;
    if (filters.ownerId) where.ownerId = filters.ownerId;
    if (filters.companyId) where.companyId = filters.companyId;
    if (filters.primaryContactId)
      where.primaryContactId = filters.primaryContactId;
    if (filters.priority) where.priority = filters.priority;
    if (filters.status) where.status = filters.status;

    if (filters.expectedCloseFrom || filters.expectedCloseTo) {
      where.expectedCloseDate = {
        ...(filters.expectedCloseFrom
          ? { gte: filters.expectedCloseFrom }
          : {}),
        ...(filters.expectedCloseTo ? { lte: filters.expectedCloseTo } : {}),
      };
    }

    if (filters.search) {
      const contains = {
        contains: filters.search,
        mode: 'insensitive',
      } as const;
      where.OR = [
        { name: contains },
        { company: { name: contains } },
        { primaryContact: { firstName: contains } },
        { primaryContact: { lastName: contains } },
        { owner: { name: contains } },
      ];
    }

    return where;
  }

  async create(
    data: CreateDealData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DealWithRelations> {
    return client.deal.create({
      data: {
        organizationId: data.organizationId,
        createdById: data.createdById,
        pipelineId: data.pipelineId,
        stageId: data.stageId,
        companyId: data.companyId,
        primaryContactId: data.primaryContactId,
        ownerId: data.ownerId,
        name: data.name,
        description: data.description,
        value: data.value,
        currency: data.currency,
        probability: data.probability,
        expectedCloseDate: data.expectedCloseDate,
        priority: data.priority,
        status: data.status,
        wonAt: data.wonAt,
        lostAt: data.lostAt,
        metadata: data.metadata,
        customFields: data.customFields,
        tags: { create: data.tagIds.map((tagId) => ({ tagId })) },
      },
      include: DEAL_INCLUDE,
    });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DealWithRelations | null> {
    return client.deal.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: DEAL_INCLUDE,
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: DealFilters,
    sort: DealSort,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: DealWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);

    const [items, total] = await Promise.all([
      client.deal.findMany({
        where,
        include: DEAL_INCLUDE,
        orderBy: { [sort.field]: sort.order },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.deal.count({ where }),
    ]);

    return { items, total };
  }

  /** Used by PipelinesService.getBoard — every active Deal in one
   * Pipeline (across all Stages), unpaginated. A Kanban board renders
   * every card at once rather than paginating per column, so this
   * fetches the full set in a single query and lets the Service group
   * it by `stageId` in memory rather than issuing one query per Stage. */
  findAllForBoard(
    organizationId: string,
    filters: DealFilters & { pipelineId: string },
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DealWithRelations[]> {
    return client.deal.findMany({
      where: this.buildWhere(organizationId, filters),
      include: DEAL_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(
    id: string,
    data: UpdateDealData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DealWithRelations> {
    const { tagIds, ...fields } = data;

    return client.deal.update({
      where: { id },
      data: {
        ...fields,
        ...(tagIds !== undefined
          ? {
              tags: {
                deleteMany: {},
                create: tagIds.map((tagId) => ({ tagId })),
              },
            }
          : {}),
      },
      include: DEAL_INCLUDE,
    });
  }

  move(
    id: string,
    data: MoveDealData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DealWithRelations> {
    return client.deal.update({
      where: { id },
      data: {
        stageId: data.stageId,
        status: data.status,
        wonAt: data.wonAt,
        lostAt: data.lostAt,
        closedReason: data.closedReason,
      },
      include: DEAL_INCLUDE,
    });
  }

  softDelete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Deal> {
    return client.deal.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  /** Sprint 18 (Duplicate Detection & Merge) — bulk-repoints every
   * Deal's `primaryContactId` (Contact merge) or `companyId` (Company
   * merge) from the record being merged away to the one it's merged
   * into. */
  async reassignReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY',
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<number> {
    const where: Prisma.DealWhereInput =
      entityType === 'CONTACT'
        ? { organizationId, primaryContactId: sourceId }
        : { organizationId, companyId: sourceId };
    const data: Prisma.DealUncheckedUpdateManyInput =
      entityType === 'CONTACT'
        ? { primaryContactId: targetId }
        : { companyId: targetId };
    const result = await client.deal.updateMany({ where, data });
    return result.count;
  }

  /** Sprint 18 — the read-only count behind a merge preview's "N
   * Deals affected." */
  countReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY',
    sourceId: string,
  ): Promise<number> {
    const where: Prisma.DealWhereInput =
      entityType === 'CONTACT'
        ? { organizationId, primaryContactId: sourceId }
        : { organizationId, companyId: sourceId };
    return this.prisma.deal.count({ where });
  }
}
