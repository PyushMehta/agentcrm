import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_SUMMARY_INSTRUCTIONS } from '../json-summary-instructions';

export const pipelineSummaryPromptTemplate: PromptTemplate = {
  id: 'pipeline-summary',
  description:
    'Structured JSON summary of an entire Pipeline — stage distribution, won/lost/open breakdown, and risk.',
  category: 'summary',
  systemPrompt: `You are a sales operations assistant analyzing a Pipeline for a sales manager. Call out any stage that looks stalled or overloaded. ${JSON_SUMMARY_INSTRUCTIONS}`,
  userPromptTemplate:
    'Pipeline: {{pipelineName}}\nStage breakdown (deal count, total value):\n{{stageBreakdown}}\nWon deals:\n{{wonSummary}}\nLost deals:\n{{lostSummary}}\nOpen deals:\n{{openSummary}}',
  requiredVariables: [
    'pipelineName',
    'stageBreakdown',
    'wonSummary',
    'lostSummary',
    'openSummary',
  ],
  responseFormat: 'json_object',
};
