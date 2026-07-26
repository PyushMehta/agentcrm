import type { LeadScoringResult } from '../interfaces/lead-scoring-result.interface';

const RECENT_DAYS_THRESHOLD = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The minimal fields `scoreLeadWithRules` needs — deliberately not the
 * full Prisma `Contact`/`LeadWithRelations` type, so this pure function
 * stays decoupled from the ORM shape, same as every other file under
 * `formatting/` in this codebase (e.g. `format-deals.util.ts`). */
export interface RuleScoringInput {
  source: string | null;
  createdAt: Date;
  email: string | null;
  phone: string | null;
  tags: string[];
}

/**
 * The always-available, no-external-dependency scoring path — runs
 * entirely in-process, never fails, never needs `AiService`. Every
 * signal is additive and independently explainable, which is also why
 * the reason string is built the same way the score is (one clause per
 * signal that actually fired) rather than a single templated sentence.
 *
 * Weights match the brief exactly: is a lead (+20), referral source
 * (+30), created within the last 7 days (+20), has both email and phone
 * (+15), tagged VIP (+15) — 100 max, so the trailing clamp is defense in
 * depth, not load-bearing.
 */
export function scoreLeadWithRules(lead: RuleScoringInput): LeadScoringResult {
  const reasons: string[] = [];
  let score = 0;

  // Every caller of this function already has a Contact whose status is
  // LEAD (see LeadsService) — this term exists so the weighting stays
  // literally traceable to the brief's algorithm, not because the
  // caller could pass a non-lead.
  score += 20;
  reasons.push('is an active lead');

  if (lead.source === 'REFERRAL') {
    score += 30;
    reasons.push('came from a referral, a high-quality source');
  }

  const ageDays = (Date.now() - lead.createdAt.getTime()) / MS_PER_DAY;
  if (ageDays <= RECENT_DAYS_THRESHOLD) {
    score += 20;
    reasons.push('was created recently');
  }

  if (lead.email && lead.phone) {
    score += 15;
    reasons.push('has both an email and a phone number on file');
  }

  if (lead.tags.some((tag) => tag.toUpperCase() === 'VIP')) {
    score += 15;
    reasons.push('is tagged VIP');
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    reason: `Rule-based score: ${reasons.join(', ')}.`,
    source: 'rule-based',
  };
}
