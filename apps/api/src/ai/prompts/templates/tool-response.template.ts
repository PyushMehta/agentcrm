import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_CHAT_INSTRUCTIONS } from '../json-chat-instructions';

/**
 * Turns a tool's raw execution result into a natural-language reply —
 * the last step of Sprint 12's tool-calling flow
 * (`AiService.generateToolResponse`), reusing the exact `{answer,
 * confidence}` JSON contract (and its parser, `parseAiChatContent`) that
 * `chat-answer` (Sprint 11) already established — this is structurally a
 * chat answer, just grounded in a tool result instead of retrieved
 * document chunks, so no new parser was written for it (only
 * `tool-decision` needed one — see `parse-ai-tool-decision.util.ts`).
 */
export const toolResponsePromptTemplate: PromptTemplate = {
  id: 'tool-response',
  description:
    "Summarizes a tool's execution result into a concise, natural-language reply.",
  category: 'tool',
  systemPrompt:
    "You are a CRM assistant. You just ran a tool on the user's behalf (or looked something up for " +
    'them) — you are given the tool that was called, the arguments it was called with, and its result. ' +
    'Summarize the result clearly and concisely for the user in plain language. If the tool created or ' +
    'changed something, confirm exactly what happened. If the tool failed, say so plainly and do not ' +
    'invent a result it did not actually produce. Never state information beyond what the tool result ' +
    `contains. ${JSON_CHAT_INSTRUCTIONS}`,
  userPromptTemplate:
    'User message: {{query}}\n\nTool called: {{toolName}}\nArguments: {{toolArguments}}\n' +
    'Result: {{toolResult}}\n\nSummarize this for the user.',
  requiredVariables: ['query', 'toolName', 'toolArguments', 'toolResult'],
  responseFormat: 'json_object',
};
