/**
 * Shared instruction suffix appended to every structured-summary
 * template's system prompt (Sprint 7) — one canonical wording for
 * "respond with exactly this JSON shape," reused by all five summary
 * templates so a future change to the contract (e.g. adding a field) is
 * a one-line edit here, not five separate edits that can drift out of
 * sync. Matches ParsedAiSummary / parseAiSummaryContent's validation —
 * that parser is the actual source of truth for what's required; this
 * text is what makes the model likely to satisfy it.
 */
export const JSON_SUMMARY_INSTRUCTIONS =
  'Respond ONLY with a single JSON object, no prose before or after it, matching exactly this shape: ' +
  '{"summary": string, "highlights": string[], "risks": string[], "recommendations": string[]}. ' +
  '"summary" is a 2-4 sentence executive summary covering what happened and the current status. ' +
  '"highlights" is up to 4 short bullet points of important facts worth knowing. ' +
  '"risks" is up to 3 short bullet points of potential risks or concerns (an empty array if there are none). ' +
  '"recommendations" is up to 3 short bullet points suggesting a next step. ' +
  'Keep every string concise — a phrase or a short sentence, not a paragraph. ' +
  'Do not invent facts that are not present in the provided data. ' +
  'Do not include markdown formatting, code fences, or any text outside the JSON object.';
