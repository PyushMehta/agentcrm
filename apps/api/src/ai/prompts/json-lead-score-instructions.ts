/**
 * Shared instruction suffix for the lead-scoring template (Sprint 15) —
 * same rationale as `json-recommendation-instructions.ts`: one canonical
 * wording. Matches `ParsedAiLeadScore` / `parseAiLeadScoreContent`.
 */
export const JSON_LEAD_SCORE_INSTRUCTIONS =
  'Respond ONLY with a single JSON object, no prose before or after it, matching exactly this shape: ' +
  '{"score": number, "reason": string}. ' +
  '"score" is an integer from 0 (very unlikely to convert) to 100 (very likely to convert). ' +
  '"reason" is a 2-3 sentence explanation grounded only in the data given. ' +
  'Do not invent facts that are not present in the provided data. ' +
  'Do not include markdown formatting, code fences, or any text outside the JSON object.';
