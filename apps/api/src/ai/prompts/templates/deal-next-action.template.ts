import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_RECOMMENDATION_INSTRUCTIONS } from '../json-recommendation-instructions';
import {
  DEAL_CONTEXT_USER_TEMPLATE,
  DEAL_CONTEXT_REQUIRED_VARIABLES,
} from '../deal-context-template';

export const dealNextActionPromptTemplate: PromptTemplate = {
  id: 'deal-next-action',
  description:
    'Recommends the single next action a rep should take on a Deal, with reasoning.',
  category: 'recommendation',
  systemPrompt: `You are a sales assistant recommending the single next action a rep should take on this deal. Recommend exactly one high-leverage next step and explain why, grounded only in the data given. ${JSON_RECOMMENDATION_INSTRUCTIONS}`,
  userPromptTemplate: DEAL_CONTEXT_USER_TEMPLATE,
  requiredVariables: [...DEAL_CONTEXT_REQUIRED_VARIABLES],
  responseFormat: 'json_object',
};
