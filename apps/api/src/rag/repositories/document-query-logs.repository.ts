import { Injectable } from '@nestjs/common';
import { Prisma, RagConfidence } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

export interface CreateQueryLogData {
  organizationId: string;
  askedById: string;
  query: string;
  answer: string;
  confidence: RagConfidence;
  /** The exact `AiRagSource[]` shown to the user — see schema.prisma's comment on `DocumentQueryLog.sources`. */
  sources: Prisma.InputJsonValue;
}

/**
 * The only class permitted to query the `document_query_logs` table.
 * Small, dedicated repository for a small, dedicated table — same
 * precedent as e.g. `DealTagsRepository` — rather than folding it into
 * `DocumentsRepository`, which owns a different table.
 */
@Injectable()
export class DocumentQueryLogsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: CreateQueryLogData,
    client: PrismaTransactionClient = this.prisma,
  ) {
    return client.documentQueryLog.create({ data });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ) {
    return client.documentQueryLog.findFirst({
      where: { id, organizationId },
    });
  }
}
