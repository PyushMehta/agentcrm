/**
 * Sprint 8's own formatting entry point. `formatActivitiesForPrompt`/
 * `formatDealsForPrompt` are Sprint 7's (`ai-summary/formatting/`) —
 * re-exported here rather than duplicated, so every file in this module
 * imports formatting helpers from one local path
 * (`../formatting`) regardless of which sprint a given helper originated
 * in. "No duplicated context-building logic" applies across module
 * boundaries too, not just within one.
 */
export { formatActivitiesForPrompt } from '../../ai-summary/formatting/format-activities.util';
export { formatDealsForPrompt } from '../../ai-summary/formatting/format-deals.util';
export {
  formatDealValue,
  formatExpectedCloseDate,
} from './format-deal-context.util';
