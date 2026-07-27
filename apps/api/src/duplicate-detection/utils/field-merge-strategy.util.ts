import type { MergeStrategy } from '@agentcrm/types';

export interface FieldDiff {
  source: unknown;
  target: unknown;
  winner: 'source' | 'target';
}

/**
 * Decides the winning value for ONE field of a merge. Default winner
 * is `'target'` when the caller's `MergeStrategy` doesn't name the
 * field — the brief's own "if not specified, default to 'target'
 * (target record wins)." One generic, string-keyed
 * `Record<fieldName, 'source'|'target'>` rather than the brief's
 * illustrative per-entity-type interface (`{firstName: ..., lastName:
 * ..., ...}`) — Contact/Company/Deal have different field sets, and a
 * bespoke TypeScript interface per entity type would triple the
 * surface area here for zero behavioral difference; the field NAME is
 * already the natural key.
 */
export function resolveFieldWinner(
  fieldName: string,
  sourceValue: unknown,
  targetValue: unknown,
  strategy?: MergeStrategy,
): FieldDiff {
  return {
    source: sourceValue,
    target: targetValue,
    winner: strategy?.fields?.[fieldName] ?? 'target',
  };
}

/**
 * Combines two records' `customFields` objects — the brief's own
 * `mergeCustomFields(sourceCustomFields, targetCustomFields) → combine
 * (target wins ties)`, exposed as one of three explicit strategies
 * (`'source'`/`'target'`/`'merge'`, default `'merge'`) rather than
 * always combining, so a user who genuinely wants "just take target's"
 * or "just take source's" can say so.
 */
export function mergeCustomFieldValues(
  sourceCustomFields: Record<string, unknown> | null,
  targetCustomFields: Record<string, unknown> | null,
  strategy: 'source' | 'target' | 'merge' = 'merge',
): Record<string, unknown> {
  if (strategy === 'source') return { ...(sourceCustomFields ?? {}) };
  if (strategy === 'target') return { ...(targetCustomFields ?? {}) };
  return { ...(sourceCustomFields ?? {}), ...(targetCustomFields ?? {}) };
}

/**
 * Combines two records' tag-name arrays. Default `'union'` (neither
 * record's tags are silently dropped, matching the "don't lose data"
 * spirit of the whole merge feature) — `'source'`/`'target'` exist for
 * a user who deliberately wants to discard one side's tags.
 */
export function mergeTagLists(
  sourceTags: string[],
  targetTags: string[],
  strategy: 'union' | 'source' | 'target' = 'union',
): string[] {
  if (strategy === 'source') return [...sourceTags];
  if (strategy === 'target') return [...targetTags];
  return Array.from(new Set([...targetTags, ...sourceTags]));
}
