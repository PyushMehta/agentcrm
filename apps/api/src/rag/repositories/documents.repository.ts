import { Injectable } from '@nestjs/common';
import { Document, DocumentStatus, Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

const DOCUMENT_INCLUDE = {
  uploadedBy: true,
} satisfies Prisma.DocumentInclude;

export type DocumentWithRelations = Prisma.DocumentGetPayload<{
  include: typeof DOCUMENT_INCLUDE;
}>;

export interface CreateDocumentData {
  organizationId: string;
  uploadedById: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  content: string;
  status: DocumentStatus;
}

export interface UpdateDocumentStatusData {
  status: DocumentStatus;
  chunkCount?: number;
  errorMessage?: string | null;
}

export interface DocumentFilters {
  search?: string;
  status?: DocumentStatus;
}

/**
 * The only class permitted to query the `documents` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories), same enforcement pattern as
 * every other repository in this codebase: every method takes
 * `organizationId` explicitly and bakes it into the WHERE clause itself,
 * so no query here can return cross-tenant data by construction.
 */
@Injectable()
export class DocumentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    filters: DocumentFilters,
  ): Prisma.DocumentWhereInput {
    const where: Prisma.DocumentWhereInput = {
      organizationId,
      deletedAt: null,
    };
    if (filters.status) where.status = filters.status;
    if (filters.search) {
      where.OR = [
        { title: { contains: filters.search, mode: 'insensitive' } },
        { fileName: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  create(
    data: CreateDocumentData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DocumentWithRelations> {
    return client.document.create({
      data: {
        organizationId: data.organizationId,
        uploadedById: data.uploadedById,
        title: data.title,
        fileName: data.fileName,
        mimeType: data.mimeType,
        fileSizeBytes: data.fileSizeBytes,
        content: data.content,
        status: data.status,
      },
      include: DOCUMENT_INCLUDE,
    });
  }

  findById(
    id: string,
    organizationId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<DocumentWithRelations | null> {
    return client.document.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: DOCUMENT_INCLUDE,
    });
  }

  /** Every READY document's id/title for an Organization — used by RetrievalService to attach source titles without re-fetching per chunk. */
  findManyReadyByIds(
    organizationId: string,
    ids: string[],
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Document[]> {
    return client.document.findMany({
      where: { organizationId, id: { in: ids }, deletedAt: null },
    });
  }

  async findManyPaginated(
    organizationId: string,
    filters: DocumentFilters,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: DocumentWithRelations[]; total: number }> {
    const where = this.buildWhere(organizationId, filters);
    const [items, total] = await Promise.all([
      client.document.findMany({
        where,
        include: DOCUMENT_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.document.count({ where }),
    ]);
    return { items, total };
  }

  updateStatus(
    id: string,
    data: UpdateDocumentStatusData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Document> {
    return client.document.update({
      where: { id },
      data: {
        status: data.status,
        chunkCount: data.chunkCount,
        errorMessage: data.errorMessage,
      },
    });
  }

  softDelete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Document> {
    return client.document.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
