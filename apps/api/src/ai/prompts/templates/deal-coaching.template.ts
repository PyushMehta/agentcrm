import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_RECOMMENDATION_INSTRUCTIONS } from '../json-recommendation-instructions';
import {
  DEAL_CONTEXT_USER_TEMPLATE,
  DEAL_CONTEXT_REQUIRED_VARIABLES,
} from '../deal-context-template';

export const dealCoachingPromptTemplate: PromptTemplate = {
  id: 'deal-coaching',
  description:
    'Sales coaching feedback on a Deal — biggest risk to closing and concrete guidance.',
  category: 'coaching',
  systemPrompt: `You are an experienced sales coach reviewing this deal with a rep. Identify the single biggest risk to it closing and the most useful coaching guidance, grounded only in the data given. Be direct and specific, not generic. ${JSON_RECOMMENDATION_INSTRUCTIONS}`,
  userPromptTemplate: DEAL_CONTEXT_USER_TEMPLATE,
  requiredVariables: [...DEAL_CONTEXT_REQUIRED_VARIABLES],
  responseFormat: 'json_object',
};
