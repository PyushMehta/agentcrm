import { Injectable } from '@nestjs/common';
import {
  AiService,
  type AiGenerationContext,
  type AiEmbedResult,
} from '../ai/ai.service';

/**
 * Thin, named seam between RAG's document-ingestion/retrieval code and
 * `AiService.embed()` — kept as its own class (rather than every caller
 * injecting `AiService` directly for this one purpose) so a future
 * change to embedding call conventions (e.g. batching strategy, request
 * de-duplication for identical chunk text) has exactly one place to
 * land, matching how `DocumentIngestionService`/`RetrievalService` don't
 * otherwise need to know `AiService` exists.
 */
@Injectable()
export class EmbeddingService {
  constructor(private readonly aiService: AiService) {}

  embedTexts(
    texts: string[],
    context: AiGenerationContext,
  ): Promise<AiEmbedResult> {
    return this.aiService.embed(texts, context);
  }
}
