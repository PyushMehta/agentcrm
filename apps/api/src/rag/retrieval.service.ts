import { Injectable } from '@nestjs/common';
import { AiProviderError } from '../ai/errors/ai-provider.error';
import { EmbeddingService } from './embedding.service';
import { DocumentChunksRepository } from './repositories/document-chunks.repository';

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  content: string;
  score: number;
}

// "Retrieve only top-k chunks" (Sprint 9 brief, Performance section) —
// small enough that TOP_K chunks comfortably fit in a local model's
// context alongside the question and instructions (see
// format-rag-context.util.ts's per-chunk cap).
const TOP_K = 5;
// Below this cosine similarity a chunk isn't a real match — filtering
// these out before generation is what lets RagAnswerService detect "no
// relevant content" deterministically and skip the model call entirely,
// rather than asking it to reason over noise and hope it says so.
const MIN_SIMILARITY_SCORE = 0.35;

/**
 * Organization-scoped semantic search over `DocumentChunk`. Embeds the
 * query once, scores every candidate chunk by in-memory cosine
 * similarity, and returns the top matches — see README.md "RAG
 * Knowledge Base §Why not pgvector" for why this is a full in-memory
 * scan rather than a database-side ANN query, and why that's the right
 * trade-off at this scale.
 *
 * Throws `AiProviderError` (never returns a partial/garbage result) if
 * the query itself can't be embedded — `RagAnswerService` catches this
 * the same way `AiService.generateStructured` catches a generation
 * failure, converging to the same `{status: 'unavailable'}` contract.
 */
@Injectable()
export class RetrievalService {
  constructor(
    private readonly documentChunksRepository: DocumentChunksRepository,
    private readonly embeddingService: EmbeddingService,
  ) {}

  async search(
    query: string,
    organizationId: string,
    documentIds?: string[],
  ): Promise<RetrievedChunk[]> {
    const embedResult = await this.embeddingService.embedTexts([query], {
      entityType: 'rag-query',
      entityId: organizationId,
    });
    if (embedResult.status === 'unavailable') {
      throw new AiProviderError('provider_error', embedResult.message);
    }
    const queryVector = embedResult.embeddings[0];
    if (!queryVector) {
      throw new AiProviderError(
        'invalid_response',
        'Embedding provider returned no vector for the query.',
      );
    }

    const chunks =
      await this.documentChunksRepository.findAllEmbeddedForOrganization(
        organizationId,
        documentIds,
      );

    return chunks
      .map((chunk): RetrievedChunk => ({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        content: chunk.content,
        score: cosineSimilarity(queryVector, chunk.embedding ?? []),
      }))
      .filter((result) => result.score >= MIN_SIMILARITY_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP_K);
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
