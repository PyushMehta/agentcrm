import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_LEAD_SCORE_INSTRUCTIONS } from '../json-lead-score-instructions';

export const leadScoringPromptTemplate: PromptTemplate = {
  id: 'lead-scoring',
  description:
    'Scores a Contact (status LEAD) on likelihood to convert, 0-100, with a stated reason.',
  category: 'scoring',
  systemPrompt: `You are a lead scoring expert for a B2B sales team. Score the lead's likelihood to convert into a paying customer on a scale of 0-100, grounded only in the data given. ${JSON_LEAD_SCORE_INSTRUCTIONS}`,
  userPromptTemplate: `
Lead Information:
- Name: {{contactName}}
- Company: {{companyName}}
- Source: {{source}}
- Email on file: {{hasEmail}}
- Phone on file: {{hasPhone}}
- Created {{daysOld}} days ago
- Tags: {{tags}}
- Recent activity count: {{recentActivityCount}}
`.trim(),
  requiredVariables: [
    'contactName',
    'companyName',
    'source',
    'hasEmail',
    'hasPhone',
    'daysOld',
    'tags',
    'recentActivityCount',
  ],
  responseFormat: 'json_object',
};
