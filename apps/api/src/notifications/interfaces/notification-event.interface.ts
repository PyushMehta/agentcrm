/**
 * The 11 notification sources with no existing domain event to reuse —
 * everything Sprint 10's Workflows never needed to know about (AI, RAG,
 * Chat, Agent, Email, Leads — `LEAD_CONVERTED` added Sprint 15). The
 * other 6 sources (Deal created/moved/won/lost, Company created,
 * Contact created) reuse Workflows' own `WorkflowEventPayload`/
 * `DEAL_CREATED` etc. — see `NotificationDeliveryService`'s two
 * `@OnEvent` groups.
 *
 * Deliberately NOT added to the `WorkflowEvent` Prisma enum: that enum
 * is "what a Workflow can be configured to trigger on," a narrower,
 * user-facing vocabulary Sprint 14 was never asked to extend. These are
 * plain string event names known only to `EventEmitter2` and this
 * module — extending them later never touches Workflow condition UI.
 */
export const NOTIFICATION_ONLY_EVENTS = [
  'WORKFLOW_EXECUTED',
  'WORKFLOW_FAILED',
  'AI_SUMMARY_GENERATED',
  'AI_SALES_GENERATED',
  'RAG_DOCUMENT_UPLOADED',
  'CHAT_CONVERSATION_STARTED',
  'AGENT_TOOL_EXECUTED',
  'EMAIL_RECEIVED',
  'EMAIL_SENT',
  'EMAIL_SYNC_FAILED',
  'LEAD_CONVERTED',
] as const;

export type NotificationOnlyEvent = (typeof NOTIFICATION_ONLY_EVENTS)[number];

/**
 * The payload every notification-only event carries, emitted via
 * `EventEmitter2` under the event name equal to `event` itself — same
 * "the enum value IS the emitter event name, no separate mapping table"
 * choice `WorkflowEventPayload` already made. `userId` is always the
 * intended notification recipient, resolved by the emitting Service
 * (which already knows it — see README.md "Notifications §Recipient
 * resolution" for each source's rule), never re-derived by the listener.
 * `context` is intentionally untyped, event-shaped data
 * (`NotificationFormatterService` has exactly one switch case per event
 * name that knows what's inside it for that case) — this mirrors
 * `WorkflowEventEntity` being "whatever fields this event happens to
 * have," just without forcing every event into one flat CRM-shaped
 * interface that doesn't fit a Chat/RAG/Email event at all.
 */
export interface NotificationEventPayload {
  organizationId: string;
  userId: string;
  event: NotificationOnlyEvent;
  entityType?: string;
  entityId?: string;
  context: Record<string, unknown>;
}
