import { AiProviderError } from '../errors/ai-provider.error';
import { clamp } from './text-clamp.util';

const MAX_REASON_CHARS = 500;

export interface ParsedAiLeadScore {
  score: number;
  reason: string;
}

/**
 * Validates and clamps a Provider's raw `content` into the structured
 * lead-score shape (Sprint 15) — same "never trust model responses"
 * discipline as `parseAiRecommendationContent`. `score` is coerced to an
 * integer and clamped to 0-100 rather than rejected outright when the
 * model returns something like `87.5` or `104` — a model that's close
 * but not perfectly in-range is still a usable score, unlike a missing
 * or non-numeric one, which is a genuine failure.
 */
export function parseAiLeadScoreContent(raw: string): ParsedAiLeadScore {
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
  if (typeof obj.reason !== 'string' || obj.reason.trim().length === 0) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a non-empty "reason" string.',
    );
  }

  return {
    score: Math.max(0, Math.min(100, Math.round(obj.score))),
    reason: clamp(obj.reason.trim(), MAX_REASON_CHARS),
  };
}
