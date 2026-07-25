import type { AIProviderMessage } from './ai-provider.interface';

/**
 * Architecture reservation for future conversational AI features (CRM
 * chat assistant, agent workflows). Nothing in Sprint 6 constructs or
 * persists a ConversationState — there is no chat feature yet — but the
 * shape is declared here so that when one is built, "what does a
 * conversation look like" is answered once, centrally, rather than each
 * future feature inventing its own ad hoc message history format.
 *
 * Deliberately organization-scoped and user-scoped (not just a bare
 * message list) so a future implementation is multi-tenant-safe from the
 * start, matching every other entity in this codebase — see
 * docs/02_DATABASE.md's multi-tenancy rule.
 */
export interface ConversationState {
  id: string;
  organizationId: string;
  userId: string;
  messages: AIProviderMessage[];
  /** Free-form context a future agent loop could carry between turns — e.g. the CRM record currently in view. */
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Reservation for a future multi-step agent loop (LangGraph or
 * hand-rolled) — a named node in a graph of AI/tool/condition steps, per
 * docs/01_PRD.md's "Visual AI Workflow Builder" future scope. Not wired
 * to anything; declared so the eventual orchestration layer has a
 * pre-agreed vocabulary to target instead of retrofitting one.
 */
export interface AgentWorkflowStep {
  id: string;
  kind: 'llm' | 'tool' | 'condition' | 'database' | 'notification';
  name: string;
  next: string[];
}
