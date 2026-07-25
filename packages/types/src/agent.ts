/**
 * AI Agent (Tool Calling) shapes shared between apps/api (Agent module)
 * and apps/web (the /chat page's tool cards) — see
 * docs/PRODUCT_STRUCTURE.md §3.
 *
 * Sprint 12 note: this is TOOL CALLING only — one tool, one decision, no
 * planning loop, no autonomous execution, no memory. See README.md "AI
 * Agent (Tool Calling)" for the full scope boundary. `AgentToolDefinition`
 * mirrors apps/api's `ToolDefinition` (Sprint 6) — the wire-safe subset a
 * frontend or future Developer Mode Tool Registry UI needs; there is
 * exactly one underlying list (`ToolRegistryService`), never a
 * hand-maintained frontend copy.
 */
import type { ChatSource } from './chat';
import type { RagConfidenceLevel } from './ai';

export const TOOL_CATEGORIES = ['read', 'write'] as const;
export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export interface AgentToolParameter {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  required?: boolean;
  enum?: string[];
}

export interface AgentToolDefinition {
  name: string;
  description: string;
  category: ToolCategory;
  parameters: Record<string, AgentToolParameter>;
  requiredPermission: string;
}

/** What the model decided, before anything executes — `tool: null` means
 * "no tool needed, answer normally." Never trusted as-is: the backend
 * re-validates `tool`/`arguments` against the real registry and the
 * caller's real permissions before anything runs, both at decide-time
 * (read tools) and again at confirm-time (write tools) — see README.md
 * "AI Agent §Never trust model output, twice." */
export interface ToolDecision {
  tool: string | null;
  arguments: Record<string, unknown>;
  confidence: RagConfidenceLevel;
}

/** The result of actually running a tool — always structurally valid
 * even on failure (`success: false` + `error`), never a thrown
 * exception the caller has to catch; see README.md "AI Agent §Error
 * handling." */
export interface ToolExecutionResult {
  success: boolean;
  data?: unknown;
  error?: string;
}

export interface AgentDecideInput {
  conversationId?: string;
  message: string;
}

/** The frontend echoes back exactly the `tool`/`arguments` it displayed
 * in the confirmation card — the backend does not trust this echo at
 * face value and re-validates everything (permission, argument shape,
 * entity ownership) as if seeing it for the first time. */
export interface AgentConfirmInput {
  conversationId: string;
  tool: string;
  arguments: Record<string, unknown>;
}

export interface AgentAnswer {
  messageId: string;
  answer: string;
  sources: ChatSource[];
  confidence: RagConfidenceLevel;
  /** Present only when this answer followed a tool execution (read tool,
   * or a confirmed write tool) — absent for a plain RAG-grounded answer
   * with no tool involved. */
  toolResult?: ToolExecutionResult;
  generatedAt: string;
  model: string;
}

export interface AgentResponseOk {
  status: 'ok';
  conversationId: string;
  decision: ToolDecision;
  /** True only for a validated WRITE tool awaiting `POST /agent/confirm`
   * — in that case `result` is absent, since nothing has executed yet. */
  requiresConfirmation: boolean;
  result?: AgentAnswer;
}

export interface AgentResponseUnavailable {
  status: 'unavailable';
  conversationId?: string;
  message: string;
}

export type AgentResponse = AgentResponseOk | AgentResponseUnavailable;
