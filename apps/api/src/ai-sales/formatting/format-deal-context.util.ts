import type { Deal } from '@agentcrm/types';

/** `Deal.value` is a decimal string or null (see packages/types/src/deals.ts) — same `$` + as-is rendering Sprint 7's formatters use, no currency-symbol guessing beyond that. */
export function formatDealValue(deal: Pick<Deal, 'value'>): string {
  return deal.value ? `$${deal.value}` : 'not set';
}

export function formatExpectedCloseDate(
  deal: Pick<Deal, 'expectedCloseDate'>,
): string {
  return deal.expectedCloseDate
    ? new Date(deal.expectedCloseDate).toLocaleDateString()
    : 'not set';
}
