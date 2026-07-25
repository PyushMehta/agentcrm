import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_SUMMARY_INSTRUCTIONS } from '../json-summary-instructions';

export const companySummaryPromptTemplate: PromptTemplate = {
  id: 'company-summary',
  description:
    'Structured JSON summary of a Company — firmographics, associated deals, and recent activity.',
  category: 'summary',
  systemPrompt: `You are a CRM sales assistant analyzing a Company account. ${JSON_SUMMARY_INSTRUCTIONS}`,
  userPromptTemplate:
    'Company: {{companyName}}\nIndustry: {{industry}}\nContacts on file: {{contactCount}}\nDeals:\n{{dealsSummary}}\nRecent activity (most recent first):\n{{recentActivity}}',
  requiredVariables: [
    'companyName',
    'industry',
    'contactCount',
    'dealsSummary',
    'recentActivity',
  ],
  responseFormat: 'json_object',
};
