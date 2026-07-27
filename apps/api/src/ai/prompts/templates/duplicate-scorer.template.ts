import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_DUPLICATE_SCORE_INSTRUCTIONS } from '../json-duplicate-score-instructions';

export const duplicateScorerPromptTemplate: PromptTemplate = {
  id: 'duplicate-scorer',
  description:
    'Scores two business records (Contact, Company, or Deal) on likelihood of being duplicates, 0-100, with reasoning.',
  category: 'scoring',
  systemPrompt: `You are a duplicate-detection expert for a CRM. Score whether two records describe the same real-world entity (person, company, or deal) on a scale of 0-100, grounded only in the data given — never assume two different-looking names or emails are the same person without other supporting evidence. ${JSON_DUPLICATE_SCORE_INSTRUCTIONS}`,
  userPromptTemplate: `
Record A:
- Name: {{recordAName}}
- Email: {{recordAEmail}}
- Phone: {{recordAPhone}}
- Company: {{recordACompany}}
- Custom fields: {{recordACustomFields}}
- Created: {{recordACreated}}

Record B:
- Name: {{recordBName}}
- Email: {{recordBEmail}}
- Phone: {{recordBPhone}}
- Company: {{recordBCompany}}
- Custom fields: {{recordBCustomFields}}
- Created: {{recordBCreated}}
`.trim(),
  requiredVariables: [
    'recordAName',
    'recordAEmail',
    'recordAPhone',
    'recordACompany',
    'recordACustomFields',
    'recordACreated',
    'recordBName',
    'recordBEmail',
    'recordBPhone',
    'recordBCompany',
    'recordBCustomFields',
    'recordBCreated',
  ],
  responseFormat: 'json_object',
};
