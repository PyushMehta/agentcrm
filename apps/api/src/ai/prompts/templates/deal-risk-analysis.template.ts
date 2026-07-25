import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_RECOMMENDATION_INSTRUCTIONS } from '../json-recommendation-instructions';
import {
  DEAL_CONTEXT_USER_TEMPLATE,
  DEAL_CONTEXT_REQUIRED_VARIABLES,
} from '../deal-context-template';

export const dealRiskAnalysisPromptTemplate: PromptTemplate = {
  id: 'deal-risk-analysis',
  description:
    'Analyzes the risk that a Deal stalls or is lost, and what would mitigate it.',
  category: 'recommendation',
  systemPrompt: `You are a sales operations analyst assessing the risk that this deal stalls or is lost. Identify the primary risk factors and what would mitigate them, grounded only in the data given. ${JSON_RECOMMENDATION_INSTRUCTIONS}`,
  userPromptTemplate: DEAL_CONTEXT_USER_TEMPLATE,
  requiredVariables: [...DEAL_CONTEXT_REQUIRED_VARIABLES],
  responseFormat: 'json_object',
};
