/**
 * Shared instruction suffix for the tool-decision template (Sprint 12).
 * Unlike every other structured-output template in this codebase, a
 * missing/invalid `tool` here is not an error to recover from — it's a
 * valid, safe outcome ("no tool needed"), which is exactly how
 * `parseAiToolDecisionContent` treats it. See that parser's doc comment.
 */
export const JSON_TOOL_DECISION_INSTRUCTIONS =
  'Respond ONLY with a single JSON object, no prose before or after it, matching exactly this shape: ' +
  '{"tool": string | null, "arguments": object, "confidence": "high" | "medium" | "low"}. ' +
  'Set "tool" to the exact `name` of ONE tool from the list above only if calling it would genuinely help ' +
  'answer or fulfill the user\'s message — otherwise set "tool" to null and "arguments" to {} (an empty ' +
  'object), meaning the message should just be answered normally, with no tool call. ' +
  'When "tool" is not null, "arguments" must be an object containing only the parameter names that tool ' +
  'declares, with values of the correct type — never invent a parameter name a tool does not declare, and ' +
  "never guess a value (like an id) you were not given or cannot infer directly from the user's message; " +
  'omit a parameter entirely rather than guessing it. Call AT MOST one tool. "confidence" reflects how ' +
  'confident you are that this is the right tool and that the arguments are correct and complete. ' +
  'Do not include markdown formatting, code fences, or any text outside the JSON object.';
