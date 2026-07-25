import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_RECOMMENDATION_INSTRUCTIONS } from '../json-recommendation-instructions';
import {
  DEAL_CONTEXT_USER_TEMPLATE,
  DEAL_CONTEXT_REQUIRED_VARIABLES,
} from '../deal-context-template';

export const dealFollowupPromptTemplate: PromptTemplate = {
  id: 'deal-followup',
  description: 'Suggests how and when to follow up on a Deal.',
  category: 'recommendation',
  systemPrompt: `You are a sales assistant suggesting how and when to follow up on this deal. Recommend a specific follow-up approach and timing, grounded only in the data given. ${JSON_RECOMMENDATION_INSTRUCTIONS}`,
  userPromptTemplate: DEAL_CONTEXT_USER_TEMPLATE,
  requiredVariables: [...DEAL_CONTEXT_REQUIRED_VARIABLES],
  responseFormat: 'json_object',
};
