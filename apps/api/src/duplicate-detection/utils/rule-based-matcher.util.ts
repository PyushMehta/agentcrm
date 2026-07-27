import { nameSimilarity } from './similarity-score.util';

export interface RuleMatchableRecord {
  /** Full display name — Contact: "First Last", Company: `name`, Deal: `name`. */
  name: string;
  email?: string | null;
  phone?: string | null;
  /** The linked Company's name, when there is one — a same-company
   * match is corroborating evidence, never scored on its own. */
  companyName?: string | null;
}

export interface RuleMatchResult {
  score: number;
  matchedFields: string[];
  reasoning: string;
}

// Similarity ratio (see `nameSimilarity`) above which two names count
// as "matched" at all — chosen so "Jon Doe" vs "John Doe" (one
// character apart, ~89% similar on short names) matches, while two
// genuinely different names don't accidentally clear it.
const NAME_FUZZY_THRESHOLD = 0.82;

// Weights are deliberately NOT evenly split — see the brief's own
// "default... 'exact email match only' for rules": an exact email
// match alone (95) clears the default 75-point `scoreThreshold` on its
// own, same as the brief's stated default rule-based behavior. A lone
// phone match (70) or a lone fuzzy-name match (up to 50) does NOT
// clear 75 alone — "high precision, acceptable recall" means a single
// weaker signal, by itself, stays below the line; it only pushes a
// pair over the threshold combined with something else (e.g. name +
// same company = 60, still conservative; phone + name = well over 75).
const EMAIL_MATCH_SCORE = 95;
const PHONE_MATCH_SCORE = 70;
const NAME_MATCH_MAX_SCORE = 50;
const SAME_COMPANY_BONUS = 10;
const MIN_PHONE_DIGITS = 7; // shorter than this isn't a meaningful phone number to compare

/**
 * The always-available, no-external-dependency duplicate-scoring path
 * — mirrors Sprint 15's `scoreLeadWithRules` in spirit (pure,
 * synchronous, never fails, never needs `AiService`), applied to
 * duplicate detection instead of lead conversion likelihood. Every
 * signal is additive and independently explainable, same reasoning as
 * `scoreLeadWithRules`'s doc comment.
 */
export function scoreWithRules(
  a: RuleMatchableRecord,
  b: RuleMatchableRecord,
): RuleMatchResult {
  const matchedFields: string[] = [];
  const reasons: string[] = [];
  let score = 0;

  const emailA = normalizeEmail(a.email);
  const emailB = normalizeEmail(b.email);
  if (emailA && emailB && emailA === emailB) {
    score += EMAIL_MATCH_SCORE;
    matchedFields.push('email');
    reasons.push('exact email match');
  }

  const phoneA = normalizePhone(a.phone);
  const phoneB = normalizePhone(b.phone);
  if (phoneA && phoneB && phoneA === phoneB) {
    score += PHONE_MATCH_SCORE;
    matchedFields.push('phone');
    reasons.push('exact phone match');
  }

  const similarity = nameSimilarity(a.name, b.name);
  if (similarity >= NAME_FUZZY_THRESHOLD) {
    score += Math.round(similarity * NAME_MATCH_MAX_SCORE);
    matchedFields.push('name');
    reasons.push(
      `similar name ("${a.name}" vs "${b.name}", ${Math.round(similarity * 100)}% similar)`,
    );

    if (
      a.companyName &&
      b.companyName &&
      a.companyName.trim().toLowerCase() === b.companyName.trim().toLowerCase()
    ) {
      score += SAME_COMPANY_BONUS;
      matchedFields.push('companyName');
      reasons.push('same company');
    }
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    matchedFields,
    reasoning:
      reasons.length > 0
        ? `Rule-based match: ${reasons.join(', ')}.`
        : 'No rule-based signals matched.',
  };
}

function normalizeEmail(email?: string | null): string | null {
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

function normalizePhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= MIN_PHONE_DIGITS ? digits : null;
}
