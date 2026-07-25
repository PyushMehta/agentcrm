/**
 * Shared clamping helpers for structured AI output — used by every
 * `parse-ai-*.util.ts` validator so "how long is too long" and "what
 * counts as a valid list item" are defined once. Enforcing this in code
 * (not just asking nicely in a prompt) is what "limit summary length" /
 * "never trust model responses" actually means in practice.
 */
export function clamp(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function clampList(
  value: unknown,
  maxItems: number,
  maxItemChars: number,
): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is string =>
        typeof item === 'string' && item.trim().length > 0,
    )
    .slice(0, maxItems)
    .map((item) => clamp(item.trim(), maxItemChars));
}
