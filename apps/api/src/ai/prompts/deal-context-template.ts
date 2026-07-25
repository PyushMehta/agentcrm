/**
 * Shared user-prompt body + required-variable list for the four Sprint 8
 * deal-scoped templates (deal-next-action, deal-coaching,
 * deal-risk-analysis, deal-followup). All four ask a different question
 * about the *same* deal context — SalesAssistantService.buildDealContext
 * assembles this variable set exactly once per request and reuses it for
 * whichever of the four prompts was asked for; the four templates differ
 * only in `systemPrompt` (the "lens" applied to the same facts), never in
 * what data they're given. One canonical block here, not four copies.
 */
export const DEAL_CONTEXT_USER_TEMPLATE =
  'Deal: {{dealName}}\n' +
  'Pipeline: {{pipelineName}}\n' +
  'Stage: {{stageName}}\n' +
  'Status: {{status}}\n' +
  'Priority: {{priority}}\n' +
  'Value: {{value}}\n' +
  'Expected close date: {{expectedCloseDate}}\n' +
  'Company: {{companyName}} ({{companyIndustry}})\n' +
  'Primary contact: {{contactName}}, {{contactTitle}}\n' +
  'Recent activity (most recent first):\n{{recentActivity}}';

export const DEAL_CONTEXT_REQUIRED_VARIABLES = [
  'dealName',
  'pipelineName',
  'stageName',
  'status',
  'priority',
  'value',
  'expectedCloseDate',
  'companyName',
  'companyIndustry',
  'contactName',
  'contactTitle',
  'recentActivity',
] as const;
