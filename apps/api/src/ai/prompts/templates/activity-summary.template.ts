import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_SUMMARY_INSTRUCTIONS } from '../json-summary-instructions';

export const activitySummaryPromptTemplate: PromptTemplate = {
  id: 'activity-summary',
  description:
    'Structured JSON summary of one Activity and the timeline around it — what happened and what to do next.',
  category: 'summary',
  systemPrompt: `You are a CRM sales assistant analyzing a logged activity and the recent timeline around it. ${JSON_SUMMARY_INSTRUCTIONS}`,
  userPromptTemplate:
    'Activity: {{activityTitle}} ({{activityType}})\nPinned: {{pinned}}\nMentions: {{mentions}}\nLinked to: {{linkedTo}}\nSurrounding timeline (most recent first):\n{{recentActivity}}',
  requiredVariables: [
    'activityTitle',
    'activityType',
    'pinned',
    'mentions',
    'linkedTo',
    'recentActivity',
  ],
  responseFormat: 'json_object',
};
