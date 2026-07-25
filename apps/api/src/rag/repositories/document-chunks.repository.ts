import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

export interface CreateChunkData {
  documentId: string;
  organizationId: string;
  chunkIndex: number;
  content: string;
  metadata: Prisma.InputJsonValue | undefined;
  embedding: number[];
  embeddingModel: string;
}

/**
 * The only class permitted to query the `document_chunks` table — same
 * one-repository-per-table rule as everywhere else. `organizationId` is
 * denormalized onto every chunk (see schema.prisma's comment on
 * `DocumentChunk`) specifically so `findAllEmbeddedForOrganization` — the
 * method RetrievalService's per-query similarity scan runs — never needs
 * a join through `documents` to stay tenant-scoped.
 */
@Injectable()
export class DocumentChunksRepository {
  constructor(private readonly prisma: PrismaService) {}

  createMany(
    chunks: CreateChunkData[],
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Prisma.BatchPayload> {
    return client.documentChunk.createMany({
      data: chunks.map((c) => ({
        documentId: c.documentId,
        organizationId: c.organizationId,
        chunkIndex: c.chunkIndex,
        content: c.content,
        metadata: c.metadata,
        embedding: c.embedding,
        embeddingModel: c.embeddingModel,
      })),
    });
  }

  deleteAllForDocument(
    documentId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Prisma.BatchPayload> {
    return client.documentChunk.deleteMany({ where: { documentId } });
  }

  /**
   * Every chunk (with its embedding) for an Organization — optionally
   * narrowed to specific documents — read into memory once per query so
   * `RetrievalService` can score them all via in-memory cosine
   * similarity. See README.md "RAG Knowledge Base §Why not pgvector"
   * for why this is a full scan rather than a database-side ANN query,
   * and why that trade-off is fine at this scale.
   */
  findAllEmbeddedForOrganization(
    organizationId: string,
    documentIds: string[] | undefined,
    client: PrismaTransactionClient = this.prisma,
  ) {
    return client.documentChunk.findMany({
      where: {
        organizationId,
        document: { deletedAt: null, status: 'READY' },
        ...(documentIds && documentIds.length > 0
          ? { documentId: { in: documentIds } }
          : {}),
      },
      select: {
        id: true,
        documentId: true,
        chunkIndex: true,
        content: true,
        metadata: true,
        embedding: true,
      },
    });
  }

  findByIds(
    ids: string[],
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ) {
    return client.documentChunk.findMany({
      where: { id: { in: ids }, organizationId },
    });
  }

  async findByDocumentPaginated(
    documentId: string,
    organizationId: string,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ) {
    const where: Prisma.DocumentChunkWhereInput = {
      documentId,
      organizationId,
    };
    const [items, total] = await Promise.all([
      client.documentChunk.findMany({
        where,
        orderBy: { chunkIndex: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.documentChunk.count({ where }),
    ]);
    return { items, total };
  }
}
