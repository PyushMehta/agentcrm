import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_SUMMARY_INSTRUCTIONS } from '../json-summary-instructions';

export const dealSummaryPromptTemplate: PromptTemplate = {
  id: 'deal-summary',
  description:
    'Structured JSON summary of a single Deal — what happened, current status, highlights, risks, and a next step.',
  category: 'summary',
  systemPrompt: `You are a CRM sales assistant analyzing a Deal record for an account executive. ${JSON_SUMMARY_INSTRUCTIONS}`,
  userPromptTemplate:
    'Deal: {{dealName}}\nPipeline: {{pipelineName}}\nStage: {{stageName}}\nStatus: {{status}}\nPriority: {{priority}}\nValue: {{value}}\nOwner: {{ownerName}}\nRecent activity (most recent first):\n{{recentActivity}}',
  requiredVariables: [
    'dealName',
    'pipelineName',
    'stageName',
    'status',
    'priority',
    'value',
    'ownerName',
    'recentActivity',
  ],
  responseFormat: 'json_object',
};
