import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_SUMMARY_INSTRUCTIONS } from '../json-summary-instructions';

export const contactSummaryPromptTemplate: PromptTemplate = {
  id: 'contact-summary',
  description:
    'Structured JSON summary of a Contact — role, company, open deals, and recent activity.',
  category: 'summary',
  systemPrompt: `You are a CRM sales assistant analyzing a Contact record for a rep preparing outreach. ${JSON_SUMMARY_INSTRUCTIONS}`,
  userPromptTemplate:
    'Contact: {{contactName}}\nTitle: {{jobTitle}}\nCompany: {{companyName}}\nStatus: {{status}}\nOpen deals:\n{{dealsSummary}}\nRecent activity (most recent first):\n{{recentActivity}}',
  requiredVariables: [
    'contactName',
    'jobTitle',
    'companyName',
    'status',
    'dealsSummary',
    'recentActivity',
  ],
  responseFormat: 'json_object',
};
