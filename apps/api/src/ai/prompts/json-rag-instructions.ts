/**
 * Shared instruction suffix for the RAG answer template (Sprint 9).
 * Deliberately asks the model for `{answer, confidence}` only — no
 * `sources` field — see `packages/types/src/ai.ts`'s `AiRagSource` doc
 * comment for why sources are attached by `RagAnswerService` from real
 * retrieval results instead. Matches `ParsedAiRagAnswer` /
 * `parseAiRagAnswerContent`.
 */
export const JSON_RAG_INSTRUCTIONS =
  'Respond ONLY with a single JSON object, no prose before or after it, matching exactly this shape: ' +
  '{"answer": string, "confidence": "high" | "medium" | "low"}. ' +
  '"answer" directly answers the question using only the context excerpts given, in 1-5 sentences. ' +
  'If the context excerpts do not contain enough information to answer, say so explicitly in "answer" ' +
  '(for example: "The provided documents don\'t contain information about that.") rather than guessing. ' +
  '"confidence" is "high" only when the context directly and clearly supports the answer, ' +
  '"medium" when it partially supports it, and "low" when it does not or you are unsure. ' +
  'Do not invent facts, numbers, or claims that are not present in the context excerpts. ' +
  'Do not include markdown formatting, code fences, or any text outside the JSON object.';
