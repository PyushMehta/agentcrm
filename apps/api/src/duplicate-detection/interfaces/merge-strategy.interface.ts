/** Re-exported for discoverability inside this module's own
 * `interfaces/` folder (matching the brief's file layout) — the real
 * definition lives in `@agentcrm/types` since the frontend needs the
 * exact same shape to render/edit a merge strategy before submitting
 * it. See `field-merge-strategy.util.ts` for how each part
 * (`fields`/`customFields`/`tags`) is actually applied. */
export type { MergeStrategy } from '@agentcrm/types';
