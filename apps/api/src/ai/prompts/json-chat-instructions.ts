/**
 * Shared instruction suffix for the Chat answer template (Sprint 11).
 * Same `{answer, confidence}`-only shape as Sprint 9's
 * `JSON_RAG_INSTRUCTIONS` and for the identical reason — the model is
 * never asked for `sources`; `ChatService` attaches those itself from
 * real `RetrievalService` results. Matches `ParsedAiChatAnswer` /
 * `parseAiChatContent`.
 */
export const JSON_CHAT_INSTRUCTIONS =
  'Respond ONLY with a single JSON object, no prose before or after it, matching exactly this shape: ' +
  '{"answer": string, "confidence": "high" | "medium" | "low"}. ' +
  '"answer" directly answers the user\'s latest question using only the retrieved context and the conversation ' +
  'history given, in 1-5 sentences, and mentions which source document(s) it draws from by name where relevant. ' +
  'If the context does not contain enough information to answer, say so explicitly in "answer" ' +
  '(for example: "I don\'t have information about that in the knowledge base.") rather than guessing or using ' +
  'outside knowledge. "confidence" is "high" only when the context directly and clearly supports the answer, ' +
  '"medium" when it partially supports it, and "low" when it does not or you are unsure. ' +
  'Do not invent facts, numbers, or claims that are not present in the given context. ' +
  'Do not include markdown formatting, code fences, or any text outside the JSON object.';
