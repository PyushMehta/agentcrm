import {
  Injectable,
  Logger,
  NotFoundException,
  NotImplementedException,
} from '@nestjs/common';
import { RagConfidence, type Prisma } from '@prisma/client';
import type {
  AiRagAnswerResponse,
  AiRagSource,
  RagConfidenceLevel,
} from '@agentcrm/types';
import { AiService } from '../ai/ai.service';
import { AiProviderError } from '../ai/errors/ai-provider.error';
import { RetrievalService, type RetrievedChunk } from './retrieval.service';
import { DocumentsRepository } from './repositories/documents.repository';
import { DocumentQueryLogsRepository } from './repositories/document-query-logs.repository';
import {
  formatChunksForPrompt,
  previewChunk,
} from './formatting/format-rag-context.util';

const NO_CONTEXT_ANSWER =
  "I couldn't find any relevant information in the knowledge base for this question.";

/**
 * The RAG flow's business-layer orchestrator — the only class that
 * touches both `RetrievalService` and `AiService`, so "how does a
 * question become a grounded answer" lives in exactly one place.
 * `RagController` calls this and nothing else (thin controller); this
 * calls `AiService`, never a Provider or the ModelRouter directly (same
 * invariant every AI-touching business service in this codebase holds).
 */
@Injectable()
export class RagAnswerService {
  private readonly logger = new Logger(RagAnswerService.name);

  constructor(
    private readonly retrievalService: RetrievalService,
    private readonly documentsRepository: DocumentsRepository,
    private readonly documentQueryLogsRepository: DocumentQueryLogsRepository,
    private readonly aiService: AiService,
  ) {}

  async answer(
    query: string,
    organizationId: string,
    askedById: string,
    documentIds: string[] | undefined,
  ): Promise<AiRagAnswerResponse> {
    try {
      const retrieved = await this.retrievalService.search(
        query,
        organizationId,
        documentIds,
      );

      if (retrieved.length === 0) {
        // Deterministic short-circuit — no relevant chunks means no
        // model call can produce a grounded answer, so don't spend
        // 15-30s asking a local model to say "I don't know" when the
        // retrieval step already knows that for certain.
        return this.persist({
          organizationId,
          askedById,
          query,
          answer: NO_CONTEXT_ANSWER,
          confidence: 'low',
          sources: [],
          model: 'none',
        });
      }

      const context = formatChunksForPrompt(retrieved);
      const generation = await this.aiService.generateRagAnswer(
        'rag-answer',
        { query, context },
        { entityType: 'rag', entityId: organizationId },
      );

      if (generation.status === 'unavailable') {
        return { status: 'unavailable', message: generation.message };
      }

      const sources = await this.buildSources(retrieved, organizationId);

      return this.persist({
        organizationId,
        askedById,
        query,
        answer: generation.answer,
        confidence: generation.confidence,
        sources,
        model: generation.model,
      });
    } catch (err) {
      if (
        err instanceof AiProviderError ||
        err instanceof NotImplementedException
      ) {
        const reason =
          err instanceof AiProviderError ? err.reason : 'not_implemented';
        this.logger.warn(
          `rag query unavailable organization=${organizationId} reason=${reason}`,
        );
        return { status: 'unavailable', message: 'AI answer unavailable.' };
      }
      throw err;
    }
  }

  async getSources(
    queryId: string,
    organizationId: string,
  ): Promise<AiRagSource[]> {
    const log = await this.documentQueryLogsRepository.findById(
      queryId,
      organizationId,
    );
    if (!log) {
      throw new NotFoundException(`Query ${queryId} was not found.`);
    }
    return log.sources as unknown as AiRagSource[];
  }

  /**
   * Real document titles for the retrieved chunks — the model never
   * produces these itself (see `AiRagSource`'s doc comment in
   * packages/types/src/ai.ts). One lookup for every distinct source
   * document, not one per chunk.
   */
  private async buildSources(
    retrieved: RetrievedChunk[],
    organizationId: string,
  ): Promise<AiRagSource[]> {
    const documentIds = Array.from(new Set(retrieved.map((r) => r.documentId)));
    const documents = await this.documentsRepository.findManyReadyByIds(
      organizationId,
      documentIds,
    );
    const titleById = new Map(documents.map((d) => [d.id, d.title]));

    return retrieved.map((r) => ({
      documentId: r.documentId,
      title: titleById.get(r.documentId) ?? 'Untitled document',
      chunkPreview: previewChunk(r.content),
      score: Math.round(r.score * 1000) / 1000,
    }));
  }

  private async persist(input: {
    organizationId: string;
    askedById: string;
    query: string;
    answer: string;
    confidence: RagConfidenceLevel;
    sources: AiRagSource[];
    model: string;
  }): Promise<AiRagAnswerResponse> {
    const log = await this.documentQueryLogsRepository.create({
      organizationId: input.organizationId,
      askedById: input.askedById,
      query: input.query,
      answer: input.answer,
      confidence: input.confidence.toUpperCase() as RagConfidence,
      // AiRagSource is a plain, JSON-safe interface — same TS
      // index-signature limitation as ChunkMetadata in
      // DocumentIngestionService, not an actual type mismatch.
      sources: input.sources as unknown as Prisma.InputJsonValue,
    });

    return {
      status: 'ok',
      answer: input.answer,
      sources: input.sources,
      confidence: input.confidence,
      queryId: log.id,
      generatedAt: log.createdAt.toISOString(),
      model: input.model,
    };
  }
}
