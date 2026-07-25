/**
 * AI Chat Assistant shapes shared between apps/api (Chat module) and
 * apps/web (the /chat page) — see docs/PRODUCT_STRUCTURE.md §3. Same
 * conventions as documents.ts: `Conversation`/`ConversationSummary`
 * follow the persisted-CRM-record pattern (Summary for lists, full
 * shape for detail), not the ephemeral discriminated-union pattern used
 * for one-shot AI-generated content (AiSummaryResponse etc.) — a
 * Conversation is a durable record a user reads back later, exactly
 * like a Document.
 *
 * Sprint 11 note: this is a multi-turn, RAG-grounded assistant — NOT an
 * agent, NOT tool-calling, NOT LangGraph. See README.md "AI Chat
 * Assistant" for the full scope boundary.
 */
import type { RagConfidenceLevel } from './ai';
import type { ToolExecutionResult } from './agent';

export const CONVERSATION_MESSAGE_ROLES = [
  'USER',
  'ASSISTANT',
  'SYSTEM',
] as const;
export type ConversationMessageRole =
  (typeof CONVERSATION_MESSAGE_ROLES)[number];

/** One retrieved chunk cited by an ASSISTANT message — identical shape to
 * Sprint 9's `AiRagSource`, kept as its own type rather than reused
 * directly since chat's citation surface is conceptually independent of
 * the one-shot RAG query endpoint (nothing here depends on `AiRagSource`
 * changing or not). Assembled by `ChatService` from real
 * `RetrievalService` results — never trusted from the model, same
 * "Never trust the model for citations" rule Sprint 9 established. */
export interface ChatSource {
  documentId: string;
  title: string;
  score: number;
  preview: string;
}

export interface ConversationMessage {
  id: string;
  role: ConversationMessageRole;
  content: string;
  /** Populated on ASSISTANT messages only — the sources/confidence that
   * produced this answer, persisted so reloading a conversation doesn't
   * need to re-run retrieval. Null on USER/SYSTEM messages. */
  sources: ChatSource[] | null;
  confidence: RagConfidenceLevel | null;
  /** Sprint 12 addition — populated on an ASSISTANT message that
   * followed a tool execution (a read tool, or a confirmed write tool),
   * so reloading a conversation's history can re-render its tool result
   * without re-running anything. Null on a plain RAG-grounded answer
   * with no tool involved, and on USER/SYSTEM messages. */
  toolResult: ToolExecutionResult | null;
  createdAt: string;
}

/** List-row shape for `GET /chat/conversations` — no messages, keeping
 * the list light (same reasoning as `DocumentSummary` vs `Document`). */
export interface ConversationSummary {
  id: string;
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

/** `GET /chat/conversations/:id` — full turn-by-turn history. */
export interface Conversation extends ConversationSummary {
  messages: ConversationMessage[];
}

export interface SendMessageInput {
  /** Omit to start a new Conversation. */
  conversationId?: string;
  message: string;
}

export interface ChatAnswerSuccess {
  status: 'ok';
  conversationId: string;
  messageId: string;
  answer: string;
  sources: ChatSource[];
  confidence: RagConfidenceLevel;
  generatedAt: string;
  model: string;
}

export interface ChatAnswerUnavailable {
  status: 'unavailable';
  /** Still present — the Conversation and the user's own message are
   * persisted before generation is attempted, so the client can retry
   * (via `POST /chat/conversations/:id/regenerate`) without resending
   * the question. Absent only if conversation creation itself failed
   * (a genuine error, not a graceful-degradation case). */
  conversationId?: string;
  message: string;
}

export type ChatAnswerResponse = ChatAnswerSuccess | ChatAnswerUnavailable;

export interface ConversationsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
}

export interface RenameConversationInput {
  title: string;
}
