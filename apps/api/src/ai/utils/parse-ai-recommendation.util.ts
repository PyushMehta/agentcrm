import { AiProviderError } from '../errors/ai-provider.error';
import { clamp, clampList } from './text-clamp.util';

const MAX_TITLE_CHARS = 120;
const MAX_SUMMARY_CHARS = 800;
const MAX_ITEMS = 5;
const MAX_ITEM_CHARS = 240;

export interface ParsedAiRecommendation {
  title: string;
  summary: string;
  reasoning: string[];
  actions: string[];
}

/**
 * Validates and clamps a Provider's raw `content` into the structured
 * recommendation shape shared by the four Sprint 8 "single suggestion"
 * endpoints (Next Best Action, Sales Coaching, Risk Analysis, Follow-up
 * Suggestion) — same "never trust model responses" discipline as
 * `parseAiSummaryContent`. Both `title` and `summary` are required
 * (unlike the summary parser, which only requires `summary`) — a
 * recommendation with reasoning but no stated title/summary isn't
 * usable as a recommendation.
 */
export function parseAiRecommendationContent(
  raw: string,
): ParsedAiRecommendation {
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
  if (typeof obj.title !== 'string' || obj.title.trim().length === 0) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a non-empty "title" string.',
    );
  }
  if (typeof obj.summary !== 'string' || obj.summary.trim().length === 0) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a non-empty "summary" string.',
    );
  }

  return {
    title: clamp(obj.title.trim(), MAX_TITLE_CHARS),
    summary: clamp(obj.summary.trim(), MAX_SUMMARY_CHARS),
    reasoning: clampList(obj.reasoning, MAX_ITEMS, MAX_ITEM_CHARS),
    actions: clampList(obj.actions, MAX_ITEMS, MAX_ITEM_CHARS),
  };
}
