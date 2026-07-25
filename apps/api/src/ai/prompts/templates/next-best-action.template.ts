import type { PromptTemplate } from '../interfaces/prompt-template.interface';

export const nextBestActionPromptTemplate: PromptTemplate = {
  id: 'next-best-action',
  description:
    'Recommends the single next action a rep should take on a record, with a rationale.',
  category: 'recommendation',
  systemPrompt:
    'You are a sales assistant embedded in a CRM. Given the state of a record, recommend exactly one next action the rep should take, and one sentence of rationale for why it is the highest-leverage next step. Do not invent facts not present in the provided data.',
  userPromptTemplate:
    'Record type: {{recordType}}\nRecord: {{recordName}}\nCurrent state:\n{{currentState}}\n\nRecommend the next best action.',
  requiredVariables: ['recordType', 'recordName', 'currentState'],
  responseFormat: 'text',
};
