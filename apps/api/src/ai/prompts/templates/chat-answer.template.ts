import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_CHAT_INSTRUCTIONS } from '../json-chat-instructions';

/**
 * The one template behind the whole AI Chat Assistant (Sprint 11) — a
 * single multi-turn, RAG-grounded answer, not a running agent
 * conversation the model itself manages. `history` and `context` are
 * assembled fresh by `ChatService` on every call (see
 * format-conversation-history.util.ts / format-rag-context.util.ts) —
 * this template has no memory of its own between calls, matching "No
 * long-term memory" / "No summarization" from the sprint brief.
 */
export const chatAnswerPromptTemplate: PromptTemplate = {
  id: 'chat-answer',
  description:
    'Multi-turn CRM assistant answer, grounded in retrieved knowledge-base context and recent conversation history.',
  category: 'chat',
  systemPrompt:
    'You are a CRM assistant. Only answer using the retrieved CRM context provided below — never invent ' +
    "information or use outside knowledge. If the context is insufficient to answer, say you don't know, " +
    'clearly and honestly. Be concise. Always mention which source document(s) your answer is grounded in. ' +
    `${JSON_CHAT_INSTRUCTIONS}`,
  userPromptTemplate:
    'Conversation so far (most recent last):\n{{history}}\n\n' +
    'Retrieved context (numbered, most relevant first):\n{{context}}\n\n' +
    'User question: {{query}}\n\nAnswer the question using only the context above.',
  requiredVariables: ['history', 'context', 'query'],
  responseFormat: 'json_object',
};
