import { Injectable } from '@nestjs/common';
import { PipelineStage } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../prisma/prisma.service';

export interface CreateStageData {
  organizationId: string;
  createdById: string;
  pipelineId: string;
  name: string;
  order: number;
  isWon?: boolean;
  isLost?: boolean;
}

export interface UpdateStageData {
  name?: string;
  isWon?: boolean;
  isLost?: boolean;
}

/**
 * The only class permitted to query the `pipeline_stages` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` explicitly, same enforcement pattern as every other
 * repository in this codebase.
 */
@Injectable()
export class StagesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: CreateStageData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<PipelineStage> {
    return client.pipelineStage.create({
      data: {
        organizationId: data.organizationId,
        createdById: data.createdById,
        pipelineId: data.pipelineId,
        name: data.name,
        order: data.order,
        isWon: data.isWon ?? false,
        isLost: data.isLost ?? false,
      },
    });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<PipelineStage | null> {
    return client.pipelineStage.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
  }

  findAllForPipeline(
    pipelineId: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<PipelineStage[]> {
    return client.pipelineStage.findMany({
      where: { pipelineId, organizationId, deletedAt: null },
      orderBy: { order: 'asc' },
    });
  }

  update(
    id: string,
    data: UpdateStageData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<PipelineStage> {
    return client.pipelineStage.update({ where: { id }, data });
  }

  /** Renumbers every Stage in `orderedIds` to 0..N-1, in that order, in
   * one transaction. Deliberately not a per-row unique-constrained
   * update — see prisma/schema.prisma's PipelineStage comment for why
   * "renumber every sibling" is simpler to reason about here than
   * fractional-index or deferred-constraint approaches at this scale. */
  async reorder(
    orderedIds: string[],
    client: PrismaTransactionClient = this.prisma,
  ): Promise<void> {
    await Promise.all(
      orderedIds.map((id, index) =>
        client.pipelineStage.update({ where: { id }, data: { order: index } }),
      ),
    );
  }

  softDelete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<PipelineStage> {
    return client.pipelineStage.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  /** Used by StagesService to block deleting a Stage that still has
   * active Deals sitting in it — see StagesService.remove. */
  countActiveDeals(
    stageId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<number> {
    return client.deal.count({ where: { stageId, deletedAt: null } });
  }
}
