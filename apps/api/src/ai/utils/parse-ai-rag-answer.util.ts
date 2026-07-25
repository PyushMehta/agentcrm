import type { RagConfidenceLevel } from '@agentcrm/types';
import { RAG_CONFIDENCE_LEVELS } from '@agentcrm/types';
import { AiProviderError } from '../errors/ai-provider.error';
import { clamp } from './text-clamp.util';

const MAX_ANSWER_CHARS = 1500;
const DEFAULT_CONFIDENCE: RagConfidenceLevel = 'low';

export interface ParsedAiRagAnswer {
  answer: string;
  confidence: RagConfidenceLevel;
}

/**
 * Validates the model's own `{answer, confidence}` output — deliberately
 * **not** `sources`; see `packages/types/src/ai.ts`'s `AiRagSource` doc
 * comment for why sources are assembled by `RagAnswerService` from real
 * retrieval results instead of asked of the model. Strict on `answer`
 * (missing/empty → `invalid_response`, same "never trust model
 * responses" policy as every other `parse-ai-*` validator); permissive
 * on `confidence` — defaults to `'low'` rather than rejecting an
 * otherwise-good answer over a formatting slip, since an under-confident
 * default is the safe direction to fail in for a grounded-answer system.
 */
export function parseAiRagAnswerContent(raw: string): ParsedAiRagAnswer {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new AiProviderError(
      'invalid_response',
      'Model did not return valid JSON.',
    );
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AiProviderError(
      'invalid_response',
      'Model response was not a JSON object.',
    );
  }

  const obj = data as Record<string, unknown>;
  if (typeof obj.answer !== 'string' || obj.answer.trim().length === 0) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a non-empty "answer" string.',
    );
  }

  const rawConfidence =
    typeof obj.confidence === 'string'
      ? obj.confidence.toLowerCase()
      : undefined;
  const confidence = (RAG_CONFIDENCE_LEVELS as readonly string[]).includes(
    rawConfidence ?? '',
  )
    ? (rawConfidence as RagConfidenceLevel)
    : DEFAULT_CONFIDENCE;

  return {
    answer: clamp(obj.answer.trim(), MAX_ANSWER_CHARS),
    confidence,
  };
}
