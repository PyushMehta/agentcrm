import type { PromptTemplate } from '../interfaces/prompt-template.interface';

export const salesCoachingPromptTemplate: PromptTemplate = {
  id: 'sales-coaching',
  description:
    'Offers coaching feedback on a deal in progress — risks, gaps, and suggested angles.',
  category: 'coaching',
  systemPrompt:
    'You are an experienced sales coach embedded in a CRM. Given the state of a deal, identify the single biggest risk to it closing and one concrete, specific action the rep could take this week. Be direct and specific, not generic. Do not invent facts not present in the provided data.',
  userPromptTemplate:
    'Deal: {{dealName}}\nStage: {{stageName}}\nDays in stage: {{daysInStage}}\nRecent activity:\n{{recentActivity}}\n\nProvide coaching feedback.',
  requiredVariables: ['dealName', 'stageName', 'daysInStage', 'recentActivity'],
  responseFormat: 'text',
};
