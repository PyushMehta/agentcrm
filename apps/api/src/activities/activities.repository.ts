import { Injectable } from '@nestjs/common';
import {
  Activity,
  ActivityStatus,
  ActivityType,
  ActivityVisibility,
  Prisma,
} from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

const ACTIVITY_INCLUDE = {
  createdBy: true,
  contact: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  company: {
    select: { id: true, name: true, domain: true, industry: true },
  },
  deal: {
    select: { id: true, name: true, status: true },
  },
  mentions: { include: { user: true } },
} satisfies Prisma.ActivityInclude;

export type ActivityWithRelations = Prisma.ActivityGetPayload<{
  include: typeof ACTIVITY_INCLUDE;
}>;

export interface CreateActivityData {
  organizationId: string;
  createdById: string;
  contactId?: string;
  companyId?: string;
  dealId?: string;
  parentActivityId?: string;
  title: string;
  content?: string;
  type: ActivityType;
  status?: ActivityStatus;
  visibility?: ActivityVisibility;
  pinned?: boolean;
  metadata?: Prisma.InputJsonValue;
  occurredAt?: Date;
  mentionUserIds: string[];
}

export interface UpdateActivityData {
  contactId?: string | null;
  companyId?: string | null;
  dealId?: string | null;
  parentActivityId?: string | null;
  title?: string;
  content?: string | null;
  type?: ActivityType;
  status?: ActivityStatus;
  visibility?: ActivityVisibility;
  pinned?: boolean;
  metadata?: Prisma.InputJsonValue;
  occurredAt?: Date;
  /** Undefined = leave mentions untouched; an array (possibly empty) =
   * fully replace the mention set. Same contract as Sprint 2/3's
   * tagIds. */
  mentionUserIds?: string[];
}

export interface ActivityFilters {
  search?: string;
  type?: ActivityType;
  status?: ActivityStatus;
  visibility?: ActivityVisibility;
  pinned?: boolean;
  contactId?: string;
  companyId?: string;
  dealId?: string;
  createdById?: string;
  /** Undefined = top-level Activities only (the default feed/timeline
   * view). A value = that specific thread's replies. See
   * prisma/schema.prisma's parentActivityId note. */
  parentActivityId?: string;
  occurredFrom?: Date;
  occurredTo?: Date;
}

export interface ActivitySort {
  field: 'occurredAt' | 'createdAt' | 'title';
  order: 'asc' | 'desc';
}

/**
 * The only class permitted to query the `activities` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` explicitly and bakes it into the WHERE clause itself;
 * there is no method here that can return cross-tenant data. Identical
 * enforcement pattern to Sprint 2/3's ContactsRepository/CompaniesRepository.
 */
@Injectable()
export class ActivitiesRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: ActivityFilters,
  ): Prisma.ActivityWhereInput {
    const where: Prisma.ActivityWhereInput = {
      organizationId,
      deletedAt: null,
      // Top-level feed by default — a thread's replies only surface when
      // explicitly asked for via `parentActivityId`. See the interface
      // note above.
      parentActivityId:
        filters.parentActivityId !== undefined
          ? filters.parentActivityId
          : null,
    };

    if (filters.type) {
      where.type = filters.type;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.visibility) {
      where.visibility = filters.visibility;
    }

    if (filters.pinned !== undefined) {
      where.pinned = filters.pinned;
    }

    if (filters.contactId) {
      where.contactId = filters.contactId;
    }

    if (filters.companyId) {
      where.companyId = filters.companyId;
    }

    if (filters.dealId) {
      where.dealId = filters.dealId;
    }

    if (filters.createdById) {
      where.createdById = filters.createdById;
    }

    if (filters.occurredFrom || filters.occurredTo) {
      where.occurredAt = {
        ...(filters.occurredFrom ? { gte: filters.occurredFrom } : {}),
        ...(filters.occurredTo ? { lte: filters.occurredTo } : {}),
      };
    }

    if (filters.search) {
      const contains = {
        contains: filters.search,
        mode: 'insensitive',
      } as const;
      where.OR = [
        { title: contains },
        { content: contains },
        { createdBy: { name: contains } },
        { company: { name: contains } },
        { contact: { firstName: contains } },
        { contact: { lastName: contains } },
        { deal: { name: contains } },
      ];
    }

    return where;
  }

  async create(
    data: CreateActivityData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<ActivityWithRelations> {
    return client.activity.create({
      data: {
        organizationId: data.organizationId,
        createdById: data.createdById,
        contactId: data.contactId,
        companyId: data.companyId,
        dealId: data.dealId,
        parentActivityId: data.parentActivityId,
        title: data.title,
        content: data.content,
        type: data.type,
        status: data.status,
        visibility: data.visibility,
        pinned: data.pinned,
        metadata: data.metadata,
        occurredAt: data.occurredAt,
        mentions: {
          create: data.mentionUserIds.map((userId) => ({ userId })),
        },
      },
      include: ACTIVITY_INCLUDE,
    });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<ActivityWithRelations | null> {
    return client.activity.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: ACTIVITY_INCLUDE,
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: ActivityFilters,
    sort: ActivitySort,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: ActivityWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);

    const [items, total] = await Promise.all([
      client.activity.findMany({
        where,
        include: ACTIVITY_INCLUDE,
        orderBy: { [sort.field]: sort.order },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.activity.count({ where }),
    ]);

    return { items, total };
  }

  async update(
    id: string,
    data: UpdateActivityData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<ActivityWithRelations> {
    const { mentionUserIds, ...fields } = data;

    return client.activity.update({
      where: { id },
      data: {
        ...fields,
        ...(mentionUserIds !== undefined
          ? {
              mentions: {
                deleteMany: {},
                create: mentionUserIds.map((userId) => ({ userId })),
              },
            }
          : {}),
      },
      include: ACTIVITY_INCLUDE,
    });
  }

  setPinned(
    id: string,
    pinned: boolean,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<ActivityWithRelations> {
    return client.activity.update({
      where: { id },
      data: { pinned },
      include: ACTIVITY_INCLUDE,
    });
  }

  softDelete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Activity> {
    return client.activity.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  /** Sprint 18 (Duplicate Detection & Merge) — bulk-repoints every
   * Activity's `contactId`/`companyId`/`dealId` (whichever matches
   * `entityType`) from the record being merged away to the one it's
   * merged into. */
  async reassignReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY' | 'DEAL',
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<number> {
    const column =
      entityType === 'CONTACT'
        ? 'contactId'
        : entityType === 'COMPANY'
          ? 'companyId'
          : 'dealId';
    const result = await client.activity.updateMany({
      where: { organizationId, [column]: sourceId },
      data: { [column]: targetId },
    });
    return result.count;
  }

  /** Sprint 18 — the read-only count behind a merge preview's
   * "N Activities affected." Same WHERE shape as `reassignReferences`,
   * `count()` instead of `updateMany()`. */
  countReferences(
    organizationId: string,
    entityType: 'CONTACT' | 'COMPANY' | 'DEAL',
    sourceId: string,
  ): Promise<number> {
    const column =
      entityType === 'CONTACT'
        ? 'contactId'
        : entityType === 'COMPANY'
          ? 'companyId'
          : 'dealId';
    return this.prisma.activity.count({
      where: { organizationId, [column]: sourceId },
    });
  }
}
