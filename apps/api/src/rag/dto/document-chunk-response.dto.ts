import type {
  DocumentChunkPreview as DocumentChunkPreviewShape,
  PaginatedResult,
  PaginationMeta,
} from '@agentcrm/types';
import type { DocumentChunk } from '@prisma/client';

/** `GET /documents/:id/chunks` — never includes `embedding` (see README.md "RAG Knowledge Base §Security" — "never expose raw embeddings"). */
export class DocumentChunkResponseDto implements DocumentChunkPreviewShape {
  id!: string;
  chunkIndex!: number;
  content!: string;
  metadata!: Record<string, unknown> | null;
  createdAt!: string;

  static fromEntity(chunk: DocumentChunk): DocumentChunkResponseDto {
    const dto = new DocumentChunkResponseDto();
    dto.id = chunk.id;
    dto.chunkIndex = chunk.chunkIndex;
    dto.content = chunk.content;
    dto.metadata = (chunk.metadata as Record<string, unknown> | null) ?? null;
    dto.createdAt = chunk.createdAt.toISOString();
    return dto;
  }
}

export class PaginatedDocumentChunksResponseDto implements PaginatedResult<DocumentChunkResponseDto> {
  data!: DocumentChunkResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: DocumentChunkResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedDocumentChunksResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedDocumentChunksResponseDto();
    dto.data = data;
    dto.meta = {
      total,
      totalPages,
      currentPage: page,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
    return dto;
  }
}
