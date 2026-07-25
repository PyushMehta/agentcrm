import type { WorkflowEvent } from '@agentcrm/types';

/**
 * The fields a triggering Service (DealsService/ContactsService/
 * CompaniesService) already has in hand right after a create/update/move
 * succeeds — passed straight through on the event, so
 * `WorkflowActionExecutorService` never needs to re-fetch the entity
 * (which would require WorkflowsModule to depend on DealsModule/
 * ContactsModule/CompaniesModule and reopen the exact module cycle
 * `EventEmitter2` was chosen to avoid — see README.md "Automation
 * Workflows §Why EventEmitter2, not a direct service call").
 *
 * Every field is optional because different events populate different
 * subsets (a CONTACT_CREATED event has no `dealId`, a COMPANY_CREATED
 * event has no `contactId`, etc.) — `WorkflowActionExecutorService`'s
 * per-action-type handlers each check for exactly the fields they need
 * and skip (never crash) when one is missing.
 */
export interface WorkflowEventEntity {
  dealId?: string;
  dealName?: string;
  /** Sprint 14: the Deal's owner — added purely so NotificationDeliveryService
   * (an `@OnEvent` listener on these same DEAL_* events, alongside
   * WorkflowsService) knows who to notify without EmailModule-style
   * module coupling back into DealsModule. Unused by WorkflowActionExecutorService. */
  ownerId?: string;
  pipelineId?: string;
  pipelineName?: string;
  stageId?: string;
  stageName?: string;
  isWon?: boolean;
  isLost?: boolean;
  status?: string;
  priority?: string;
  value?: string | null;
  expectedCloseDate?: string | null;
  companyId?: string;
  companyName?: string;
  companyIndustry?: string | null;
  contactId?: string;
  contactName?: string;
  contactJobTitle?: string | null;
  contactStatus?: string;
  contactSource?: string | null;
}

/** The payload every workflow event carries — emitted via `EventEmitter2`
 * under the event name equal to `event` itself (e.g. `'DEAL_CREATED'`),
 * so the Prisma enum and the emitter's event name are the same string,
 * with no separate mapping table to keep in sync. */
export interface WorkflowEventPayload {
  organizationId: string;
  /** Whoever performed the action that triggered this event — attributed
   * as the `createdById` on any Activity a workflow action creates. */
  triggeredById: string;
  event: WorkflowEvent;
  entity: WorkflowEventEntity;
}
