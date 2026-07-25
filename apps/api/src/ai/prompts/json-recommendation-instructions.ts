/**
 * Shared instruction suffix for the four Sprint 8 "single recommendation"
 * templates (deal-next-action, deal-coaching, deal-risk-analysis,
 * deal-followup) — same rationale as `json-summary-instructions.ts`: one
 * canonical wording, reused, instead of four copies that can drift.
 * Matches `ParsedAiRecommendation` / `parseAiRecommendationContent`.
 */
export const JSON_RECOMMENDATION_INSTRUCTIONS =
  'Respond ONLY with a single JSON object, no prose before or after it, matching exactly this shape: ' +
  '{"title": string, "summary": string, "reasoning": string[], "actions": string[]}. ' +
  '"title" is a short label for the recommendation, no more than 8 words. ' +
  '"summary" is a 1-3 sentence explanation. ' +
  '"reasoning" is up to 4 short bullet points explaining why, grounded only in the data given. ' +
  '"actions" is up to 3 short, concrete, actionable bullet points written in imperative mood (e.g. "Schedule a call this week"). ' +
  'Keep every string concise — a phrase or a short sentence, not a paragraph. ' +
  'Do not invent facts that are not present in the provided data. ' +
  'Do not include markdown formatting, code fences, or any text outside the JSON object.';
