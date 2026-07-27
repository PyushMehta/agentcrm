/**
 * Shared instruction suffix for the duplicate-scorer template (Sprint
 * 18) — same rationale as `json-lead-score-instructions.ts`: one
 * canonical wording. Matches `ParsedAiDuplicateScore`/
 * `parseAiDuplicateScoreContent`.
 */
export const JSON_DUPLICATE_SCORE_INSTRUCTIONS =
  'Respond ONLY with a single JSON object, no prose before or after it, matching exactly this shape: ' +
  '{"score": number, "reasoning": string, "matchedFields": string[]}. ' +
  '"score" is an integer from 0 (definitely different records) to 100 (definitely the same real-world entity duplicated). ' +
  '"reasoning" is a 2-3 sentence explanation grounded only in the data given. ' +
  '"matchedFields" lists which of the given fields (e.g. "email", "phone", "name", "company") support the match — an empty array if none clearly do. ' +
  'Do not invent facts that are not present in the provided data. ' +
  'Do not include markdown formatting, code fences, or any text outside the JSON object.';
