import type { PromptTemplate } from '../interfaces/prompt-template.interface';
import { JSON_TOOL_DECISION_INSTRUCTIONS } from '../json-tool-decision';

/**
 * The one prompt behind Sprint 12's tool-calling decision step. Given the
 * user's message and the declarative list of registered tools (see
 * `format-tools-for-prompt.util.ts` in apps/api/src/agent/formatting/),
 * the model decides whether ONE tool applies. Deliberately no
 * conversation `{{history}}` variable (unlike `chat-answer` — Sprint
 * 11) — tool-calling correctness benefits more from a single,
 * unambiguous instruction than from potentially-confusing multi-turn
 * context, and the sprint brief is explicit that this has no memory. A
 * follow-up like "actually make it $50k" referring to a deal just
 * discussed will not resolve correctly today — a documented, deliberate
 * scope limit, not an oversight (see README.md "AI Agent §Future
 * multi-tool planning").
 */
export const toolDecisionPromptTemplate: PromptTemplate = {
  id: 'tool-decision',
  description:
    "Decides whether ONE registered tool should be called to help answer/fulfill the user's message.",
  category: 'tool',
  systemPrompt:
    'You are a CRM assistant that can optionally call ONE tool to look up or act on CRM data on the ' +
    "user's behalf. You will be given the user's message and the list of tools you may call, each with " +
    'its name, description, and parameters. Only choose a tool when it would genuinely help — many ' +
    'messages need no tool at all and should just be answered normally. ' +
    `${JSON_TOOL_DECISION_INSTRUCTIONS}`,
  userPromptTemplate:
    'Available tools:\n{{tools}}\n\nUser message: {{query}}\n\n' +
    'Decide whether one of the tools above should be called to help with this message.',
  requiredVariables: ['tools', 'query'],
  responseFormat: 'json_object',
};
