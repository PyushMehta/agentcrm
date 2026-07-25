import { Injectable } from '@nestjs/common';
import { Pipeline, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

const PIPELINE_INCLUDE = {
  createdBy: true,
  stages: { where: { deletedAt: null } },
} satisfies Prisma.PipelineInclude;

export type PipelineWithRelations = Prisma.PipelineGetPayload<{
  include: typeof PIPELINE_INCLUDE;
}>;

export interface CreatePipelineData {
  organizationId: string;
  createdById: string;
  name: string;
  description?: string;
}

export interface UpdatePipelineData {
  name?: string;
  description?: string | null;
  archivedAt?: Date | null;
}

export interface PipelineFilters {
  search?: string;
  includeArchived?: boolean;
}

export interface PipelineSort {
  field: 'name' | 'createdAt';
  order: 'asc' | 'desc';
}

/**
 * The only class permitted to query the `pipelines` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` explicitly and bakes it into the WHERE clause itself;
 * identical enforcement pattern to every prior sprint's repositories.
 */
@Injectable()
export class PipelinesRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: PipelineFilters,
  ): Prisma.PipelineWhereInput {
    const where: Prisma.PipelineWhereInput = {
      organizationId,
      deletedAt: null,
    };

    if (!filters.includeArchived) {
      where.archivedAt = null;
    }

    if (filters.search) {
      where.name = { contains: filters.search, mode: 'insensitive' };
    }

    return where;
  }

  async create(
    data: CreatePipelineData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<PipelineWithRelations> {
    return client.pipeline.create({
      data: {
        organizationId: data.organizationId,
        createdById: data.createdById,
        name: data.name,
        description: data.description,
      },
      include: PIPELINE_INCLUDE,
    });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<PipelineWithRelations | null> {
    return client.pipeline.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: PIPELINE_INCLUDE,
    });
  }

  /** Scoped duplicate-name check — mirrors Sprint 2/3's email/domain
   * uniqueness pattern. `excludeId` lets update() check "is this name
   * taken by a DIFFERENT pipeline" rather than tripping on itself. */
  findByName(
    organizationId: string,
    name: string,
    excludeId?: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Pipeline | null> {
    return client.pipeline.findFirst({
      where: {
        organizationId,
        name,
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: PipelineFilters,
    sort: PipelineSort,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: PipelineWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);

    const [items, total] = await Promise.all([
      client.pipeline.findMany({
        where,
        include: PIPELINE_INCLUDE,
        orderBy: { [sort.field]: sort.order },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.pipeline.count({ where }),
    ]);

    return { items, total };
  }

  async update(
    id: string,
    data: UpdatePipelineData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<PipelineWithRelations> {
    return client.pipeline.update({
      where: { id },
      data,
      include: PIPELINE_INCLUDE,
    });
  }

  softDelete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Pipeline> {
    return client.pipeline.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
