/**
 * Shared instruction suffix for the one Sprint 8 template that drafts
 * prose instead of a recommendation (contact-followup-email). Matches
 * `ParsedAiEmailDraft` / `parseAiEmailContent`.
 */
export const JSON_EMAIL_INSTRUCTIONS =
  'Respond ONLY with a single JSON object, no prose before or after it, matching exactly this shape: ' +
  '{"subject": string, "body": string}. ' +
  '"subject" is a short, specific email subject line, no more than 12 words. ' +
  '"body" is a complete, professional follow-up email: a greeting, 2-4 short paragraphs grounded only in the ' +
  'context given, and a sign-off placeholder like "Best,\\n[Your name]". ' +
  'Do not invent facts, meetings, dates, or commitments that are not present in the provided data. ' +
  'Do not include markdown formatting, code fences, or any text outside the JSON object.';
