import { Injectable } from '@nestjs/common';
import { MergeEntityType, MergeStatus, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';
import type { MergeHistoryWithRelations } from '../dto/merge-history.dto';

const MERGE_HISTORY_INCLUDE = {
  mergedBy: true,
} satisfies Prisma.MergeHistoryInclude;

export interface CreateMergeHistoryData {
  organizationId: string;
  entityType: MergeEntityType;
  sourceId: string;
  targetId: string;
  mergedById: string;
  fieldsKept: Prisma.InputJsonValue;
  fieldsDiscarded?: Prisma.InputJsonValue;
  status: MergeStatus;
  error?: string;
}

/**
 * The only class permitted to query the `merge_history` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires
 * `organizationId` explicitly and bakes it into the WHERE clause
 * itself, identical enforcement pattern to every other Repository.
 * `create` is the ONLY write this table ever gets — see MergeHistory's
 * schema comment ("written once, already in its final state"). Its
 * `client` defaults to `this.prisma` (not required) so `MergeService`
 * can pass the shared `tx` for a SUCCESS row (written inside the same
 * transaction the merge itself runs in) while a FAILED row — written
 * after that transaction has already rolled back — uses the plain,
 * un-transacted default instead.
 */
@Injectable()
export class MergeHistoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: CreateMergeHistoryData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<MergeHistoryWithRelations> {
    return client.mergeHistory.create({
      data,
      include: MERGE_HISTORY_INCLUDE,
    });
  }

  findById(
    id: string,
    organizationId: string,
  ): Promise<MergeHistoryWithRelations | null> {
    return this.prisma.mergeHistory.findFirst({
      where: { id, organizationId },
      include: MERGE_HISTORY_INCLUDE,
    });
  }

  async findManyPaginated(
    organizationId: string,
    entityType: MergeEntityType | undefined,
    page: number,
    limit: number,
  ): Promise<{ items: MergeHistoryWithRelations[]; total: number }> {
    const where: Prisma.MergeHistoryWhereInput = {
      organizationId,
      ...(entityType ? { entityType } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.mergeHistory.findMany({
        where,
        include: MERGE_HISTORY_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.mergeHistory.count({ where }),
    ]);

    return { items, total };
  }
}
