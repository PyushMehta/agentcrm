import { AiProviderError } from '../errors/ai-provider.error';
import { clamp } from './text-clamp.util';

const MAX_REASONING_CHARS = 500;
const MAX_MATCHED_FIELDS = 20;

export interface ParsedAiDuplicateScore {
  score: number;
  reasoning: string;
  matchedFields: string[];
}

/**
 * Validates and clamps a Provider's raw `content` into the structured
 * duplicate-score shape (Sprint 18) — same "never trust model
 * responses" discipline as `parseAiLeadScoreContent`. `score` is
 * coerced to an integer and clamped to 0-100 rather than rejected
 * outright when the model returns something slightly out of range;
 * `matchedFields` defaults to an empty array (a model that scores high
 * without naming a matched field is unusual but not invalid — the
 * `reasoning` string still carries the explanation).
 */
export function parseAiDuplicateScoreContent(
  raw: string,
): ParsedAiDuplicateScore {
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
  if (typeof obj.score !== 'number' || Number.isNaN(obj.score)) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a numeric "score".',
    );
  }
  if (typeof obj.reasoning !== 'string' || obj.reasoning.trim().length === 0) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a non-empty "reasoning" string.',
    );
  }

  const matchedFields = Array.isArray(obj.matchedFields)
    ? obj.matchedFields
        .filter((field): field is string => typeof field === 'string')
        .slice(0, MAX_MATCHED_FIELDS)
    : [];

  return {
    score: Math.max(0, Math.min(100, Math.round(obj.score))),
    reasoning: clamp(obj.reasoning.trim(), MAX_REASONING_CHARS),
    matchedFields,
  };
}
