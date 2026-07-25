import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_RAG_INSTRUCTIONS } from '../json-rag-instructions';

export const ragAnswerPromptTemplate: PromptTemplate = {
  id: 'rag-answer',
  description:
    'Answers a question grounded strictly in retrieved knowledge-base excerpts. Does not hallucinate.',
  category: 'recommendation',
  systemPrompt:
    'You are a knowledge base assistant for a CRM. Answer the question using ONLY the context excerpts provided below — never your own prior knowledge. ' +
    'If the excerpts do not clearly answer the question, say so plainly instead of guessing or inventing an answer. ' +
    `${JSON_RAG_INSTRUCTIONS}`,
  userPromptTemplate:
    'Question: {{query}}\n\nContext excerpts (numbered, most relevant first):\n{{context}}\n\nAnswer the question using only the excerpts above.',
  requiredVariables: ['query', 'context'],
  responseFormat: 'json_object',
};
