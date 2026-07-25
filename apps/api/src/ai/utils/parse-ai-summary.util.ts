import { AiProviderError } from '../errors/ai-provider.error';

// "Limit summary length" (Sprint 7 brief) — enforced here, not trusted to
// the model's own restraint, since a local 4B-parameter model is more
// likely to ignore a "be concise" instruction than a frontier one.
const MAX_SUMMARY_CHARS = 1200;
const MAX_ITEMS = 6;
const MAX_ITEM_CHARS = 240;

export interface ParsedAiSummary {
  summary: string;
  highlights: string[];
  risks: string[];
  recommendations: string[];
}

/**
 * Validates and clamps a Provider's raw `content` string into the
 * structured summary shape every summary prompt asks for. This is the
 * "Validate the AI output before returning it" step from the sprint
 * brief — a model's output is untrusted input, exactly like a request
 * body, regardless of how strongly the prompt asked for JSON.
 *
 * Deliberately permissive on the array fields (missing/malformed →
 * `[]`, not a hard failure) but strict on `summary` (missing/empty →
 * throws) — a summary with no highlights is still useful, a summary
 * with no actual summary text is not.
 */
export function parseAiSummaryContent(raw: string): ParsedAiSummary {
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
  if (typeof obj.summary !== 'string' || obj.summary.trim().length === 0) {
    throw new AiProviderError(
      'invalid_response',
      'Model response is missing a non-empty "summary" string.',
    );
  }

  return {
    summary: clamp(obj.summary.trim(), MAX_SUMMARY_CHARS),
    highlights: clampList(obj.highlights),
    risks: clampList(obj.risks),
    recommendations: clampList(obj.recommendations),
  };
}

function clamp(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function clampList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is string =>
        typeof item === 'string' && item.trim().length > 0,
    )
    .slice(0, MAX_ITEMS)
    .map((item) => clamp(item.trim(), MAX_ITEM_CHARS));
}
