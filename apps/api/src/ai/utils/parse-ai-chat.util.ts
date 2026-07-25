import type { RagConfidenceLevel } from '@agentcrm/types';
import { RAG_CONFIDENCE_LEVELS } from '@agentcrm/types';
import { AiProviderError } from '../errors/ai-provider.error';
import { clamp } from './text-clamp.util';

const MAX_ANSWER_CHARS = 1500;
const DEFAULT_CONFIDENCE: RagConfidenceLevel = 'low';

export interface ParsedAiChatAnswer {
  answer: string;
  confidence: RagConfidenceLevel;
}

/**
 * Validates the model's own `{answer, confidence}` output for a chat
 * turn — structurally identical to Sprint 9's `parseAiRagAnswerContent`
 * (same strict-on-answer, permissive-on-confidence posture, same reuse
 * of `RagConfidenceLevel` rather than inventing a parallel enum for
 * chat), kept as its own function rather than reused directly so chat's
 * parsing can diverge later (e.g. a different max length) without
 * touching the RAG query endpoint's parser. Deliberately does **not**
 * parse `sources` — see `ChatSource`'s doc comment in
 * packages/types/src/chat.ts for why.
 */
export function parseAiChatContent(raw: string): ParsedAiChatAnswer {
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
