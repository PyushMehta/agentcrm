import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ChunkingService } from './chunking.service';
import { EmbeddingService } from './embedding.service';
import { DocumentsRepository } from './repositories/documents.repository';
import { DocumentChunksRepository } from './repositories/document-chunks.repository';

export interface IngestableDocument {
  id: string;
  organizationId: string;
  content: string;
}

/**
 * Orchestrates chunk → embed → persist for one Document — the one place
 * that logic lives, called identically by `DocumentsService.upload`
 * (first ingestion) and `DocumentsService.reindex` (re-ingestion from
 * the same stored `content`, e.g. after a chunking or embedding-model
 * change). No background job runs this later: it executes synchronously
 * inside the HTTP request that triggered it (uploads/reindexes are
 * deliberately capped small — see `DocumentsService`'s size limits —
 * specifically so this stays fast enough to do inline; see README.md
 * "RAG Knowledge Base §Why synchronous ingestion").
 *
 * Status transitions (`PENDING → PROCESSING → READY`/`FAILED`) are
 * recorded on the `Document` row as this runs, so a caller (or the
 * frontend) always has an accurate `status` to read, even though
 * nothing here is actually asynchronous relative to the request.
 */
@Injectable()
export class DocumentIngestionService {
  private readonly logger = new Logger(DocumentIngestionService.name);

  constructor(
    private readonly chunkingService: ChunkingService,
    private readonly embeddingService: EmbeddingService,
    private readonly documentsRepository: DocumentsRepository,
    private readonly documentChunksRepository: DocumentChunksRepository,
  ) {}

  async ingest(document: IngestableDocument): Promise<void> {
    // Idempotent — safe to call for a first ingestion (nothing to
    // delete yet) or a reindex (wipes the previous chunk set first, so
    // there's never a stale chunk left over from an old chunking pass).
    await this.documentChunksRepository.deleteAllForDocument(document.id);

    const chunks = this.chunkingService.chunk(document.content);
    if (chunks.length === 0) {
      await this.documentsRepository.updateStatus(document.id, {
        status: 'FAILED',
        chunkCount: 0,
        errorMessage: 'No extractable text content.',
      });
      return;
    }

    await this.documentsRepository.updateStatus(document.id, {
      status: 'PROCESSING',
    });

    // Never log chunk content — only entity id and count. See
    // AiService.embed's matching discipline.
    const embedResult = await this.embeddingService.embedTexts(
      chunks.map((c) => c.content),
      { entityType: 'document', entityId: document.id },
    );

    if (embedResult.status === 'unavailable') {
      this.logger.warn(
        `ingestion failed document=${document.id} reason=embedding_unavailable`,
      );
      await this.documentsRepository.updateStatus(document.id, {
        status: 'FAILED',
        chunkCount: 0,
        errorMessage: embedResult.message,
      });
      return;
    }

    await this.documentChunksRepository.createMany(
      chunks.map((c, i) => ({
        documentId: document.id,
        organizationId: document.organizationId,
        chunkIndex: c.chunkIndex,
        content: c.content,
        // ChunkMetadata is a plain `{sectionTitle?: string}` — structurally
        // JSON-safe, but Prisma's InputJsonValue requires an index
        // signature TS can't infer automatically here.
        metadata: (c.metadata ?? undefined) as
          Prisma.InputJsonValue | undefined,
        embedding: embedResult.embeddings[i] ?? [],
        embeddingModel: embedResult.model,
      })),
    );

    await this.documentsRepository.updateStatus(document.id, {
      status: 'READY',
      chunkCount: chunks.length,
      errorMessage: null,
    });

    this.logger.log(
      `ingestion ok document=${document.id} chunks=${chunks.length}`,
    );
  }
}
