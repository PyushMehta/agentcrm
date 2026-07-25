/**
 * Shared AI-layer contract types — Sprint 6 (AI Foundation).
 *
 * This sprint ships architecture only: a provider abstraction, prompt and
 * tool registries, and configuration plumbing that every future AI feature
 * (summaries, coaching, chat, RAG, tool calling) will sit on top of. No
 * generation endpoint exists yet, so the only wire contract right now is
 * the health/status shape below — see docs/04_ARCHITECTURE.md §6 for the
 * full AI Service → Model Router → Provider → Tools chain this describes.
 */

export const AI_PROVIDERS = ['openai', 'claude', 'gemini', 'local'] as const;
export type AiProviderName = (typeof AI_PROVIDERS)[number];

export interface AiHealthResponse {
  provider: AiProviderName;
  model: string;
  streamingEnabled: boolean;
  version: string;
  /**
   * Whether the active provider has the credentials it would need to make
   * a real call (an API key present in the environment, or — for the
   * local provider — no credential required at all). This is a
   * configuration check, not a live connectivity probe: Sprint 6 makes no
   * outbound calls to any model provider.
   */
  providerConfigured: boolean;
}

/**
 * Structured AI Summary contract — Sprint 7. Every summary endpoint
 * (`GET /ai/summaries/*`) returns one of these two shapes, discriminated
 * by `status`, so the frontend never has to branch on HTTP status codes
 * to render a graceful degraded state (see docs/04_ARCHITECTURE.md §10 —
 * "AI failures must never break the CRM"). `AiSummaryUnavailable` is what
 * a caller gets for *any* AI-layer failure (provider not configured,
 * timeout, rate limit, malformed model output) — the reason is logged
 * server-side, never exposed on the wire.
 */
export interface AiSummarySuccess {
  status: 'ok';
  summary: string;
  highlights: string[];
  risks: string[];
  recommendations: string[];
  generatedAt: string;
  model: string;
}

export interface AiSummaryUnavailable {
  status: 'unavailable';
  message: string;
}

export type AiSummaryResponse = AiSummarySuccess | AiSummaryUnavailable;

/**
 * Structured AI Recommendation contract — Sprint 8 (AI Sales Assistant).
 * Covers four endpoints that share one shape (Next Best Action, Sales
 * Coaching, Risk Analysis, Follow-up Suggestion) — same discriminated-
 * union pattern as `AiSummaryResponse`, deliberately a different shape
 * (title/summary/reasoning/actions vs. summary/highlights/risks/
 * recommendations) because a recommendation is a single point-in-time
 * suggestion with a stated rationale, not a status digest.
 */
export interface AiRecommendationSuccess {
  status: 'ok';
  title: string;
  summary: string;
  reasoning: string[];
  actions: string[];
  generatedAt: string;
  model: string;
}

export interface AiRecommendationUnavailable {
  status: 'unavailable';
  message: string;
}

export type AiRecommendationResponse =
  AiRecommendationSuccess | AiRecommendationUnavailable;

/**
 * Structured AI Email Draft contract — Sprint 8, `GET
 * /ai/sales/contacts/:id/email`. A draft only — per
 * docs/01_PRD.md FR-15/FR-8, AI-drafted emails are copy-to-clipboard and
 * manually sent by a human; nothing in this codebase sends email on a
 * user's behalf.
 */
export interface AiEmailDraftSuccess {
  status: 'ok';
  subject: string;
  body: string;
  generatedAt: string;
  model: string;
}

export interface AiEmailDraftUnavailable {
  status: 'unavailable';
  message: string;
}

export type AiEmailDraftResponse =
  AiEmailDraftSuccess | AiEmailDraftUnavailable;
