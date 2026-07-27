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

export const RAG_CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;
export type RagConfidenceLevel = (typeof RAG_CONFIDENCE_LEVELS)[number];

/**
 * One retrieved chunk cited by a RAG answer (Sprint 9). Deliberately
 * assembled by `RagAnswerService` from real retrieval results, never by
 * the model itself — see README.md "RAG Knowledge Base §Why the model
 * doesn't output its own sources" for why asking an LLM to echo back
 * document ids/scores is a hallucination risk this design avoids
 * entirely by construction.
 */
export interface AiRagSource {
  documentId: string;
  title: string;
  chunkPreview: string;
  score: number;
}

/**
 * Structured RAG answer contract — Sprint 9, `POST /rag/query`. Same
 * discriminated-union pattern as every other AI feature in this app.
 * `queryId` (unlike Sprints 7-8's ephemeral generations) references a
 * real, persisted `DocumentQueryLog` row — see `GET /rag/sources/:queryId`.
 */
export interface AiRagAnswerSuccess {
  status: 'ok';
  answer: string;
  sources: AiRagSource[];
  confidence: RagConfidenceLevel;
  queryId: string;
  generatedAt: string;
  model: string;
}

export interface AiRagAnswerUnavailable {
  status: 'unavailable';
  message: string;
}

export type AiRagAnswerResponse = AiRagAnswerSuccess | AiRagAnswerUnavailable;

/**
 * Structured AI Lead Score contract — Sprint 15 (Lead Management),
 * `GET /ai/leads/:id/score`. Same discriminated-union pattern as every
 * other AI feature in this app. Deliberately does NOT persist to
 * `Contact.leadScore` — this is a preview the caller must explicitly
 * accept via `PATCH /leads/:id/score` (see README.md "Lead Management").
 */
export interface AiLeadScoreSuccess {
  status: 'ok';
  score: number;
  reason: string;
  generatedAt: string;
  model: string;
}

export interface AiLeadScoreUnavailable {
  status: 'unavailable';
  message: string;
}

export type AiLeadScoreResponse = AiLeadScoreSuccess | AiLeadScoreUnavailable;

/**
 * Structured AI Duplicate Score contract — Sprint 18 (Duplicate
 * Detection & Merge), `POST /duplicate-detection/score-pair`. Same
 * discriminated-union pattern as every other AI feature in this app —
 * `status: 'unavailable'` is the honest response when the provider is
 * unreachable/unconfigured, never a fabricated score standing in for a
 * real failure (see `DuplicateDetectionService`'s rule-based fallback
 * for what actually backs a scan when this happens).
 */
export interface AiDuplicateScoreSuccess {
  status: 'ok';
  score: number;
  reasoning: string;
  matchedFields: string[];
  generatedAt: string;
  model: string;
}

export interface AiDuplicateScoreUnavailable {
  status: 'unavailable';
  message: string;
}

export type AiDuplicateScoreResponse =
  AiDuplicateScoreSuccess | AiDuplicateScoreUnavailable;
