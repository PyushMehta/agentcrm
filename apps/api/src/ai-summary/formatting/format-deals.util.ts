import type { Deal, DealBoardCard } from '@agentcrm/types';

/**
 * Renders a list of Deals as compact lines for a prompt — shared by
 * ContactSummaryService, CompanySummaryService, and PipelineSummaryService
 * so "what a deal line looks like in a prompt" is defined once.
 */
export function formatDealsForPrompt(deals: (Deal | DealBoardCard)[]): string {
  if (deals.length === 0) {
    return '(none)';
  }
  return deals
    .map((deal) => {
      const value = deal.value ? `$${deal.value}` : 'no value set';
      return `- ${deal.name} — ${value}, priority ${deal.priority}`;
    })
    .join('\n');
}
