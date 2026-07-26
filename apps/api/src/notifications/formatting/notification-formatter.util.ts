import { NotificationPriority, NotificationType } from '@prisma/client';
import type { WorkflowEventPayload } from '../../workflows/interfaces/workflow-event.interface';
import type { NotificationEventPayload } from '../interfaces/notification-event.interface';

/** What `NotificationsRepository.create` needs — everything except
 * `organizationId`, which the caller (`NotificationDeliveryService`)
 * already has from the triggering payload and attaches itself. */
export interface FormattedNotification {
  userId: string;
  type: NotificationType;
  priority: NotificationPriority;
  title: string;
  body: string;
  entityType: string | null;
  entityId: string | null;
  metadata?: Record<string, unknown> | undefined;
}

/**
 * Turns a raw domain event into the exact row `NotificationsRepository`
 * will insert — the one place in this module that knows what English
 * sentence corresponds to each `NotificationType`. Kept as plain
 * functions (not a class) since there's no state and no DI dependency:
 * every input is already fully resolved data on the event payload.
 *
 * Both functions return `null` for an event this sprint doesn't turn
 * into a notification (e.g. `DEAL_UPDATED`, which WorkflowsService
 * listens to but the brief's notification-source list never names) —
 * `NotificationDeliveryService` treats `null` as "nothing to create,"
 * never an error.
 */

/** The 4 CRM-entity events reused from Sprint 10's Workflows event bus —
 * see WorkflowEventPayload's own doc comment for why the shape is what
 * it is. A `DEAL_STAGE_CHANGED` event becomes exactly one of
 * `DEAL_MOVED`/`DEAL_WON`/`DEAL_LOST` (never more than one — the most
 * specific label wins, so a deal moving into a Won stage produces "Deal
 * won," not a redundant "Deal moved" alongside it). */
export function formatWorkflowTriggeredNotification(
  payload: WorkflowEventPayload,
): FormattedNotification | null {
  const { event, entity, triggeredById } = payload;

  switch (event) {
    case 'CONTACT_CREATED':
      return {
        userId: triggeredById,
        type: NotificationType.CONTACT_CREATED,
        priority: NotificationPriority.LOW,
        title: 'New contact added',
        body: entity.contactName
          ? `"${entity.contactName}" was added to your contacts.`
          : 'A new contact was added.',
        entityType: 'contact',
        entityId: entity.contactId ?? null,
      };

    case 'COMPANY_CREATED':
      return {
        userId: triggeredById,
        type: NotificationType.COMPANY_CREATED,
        priority: NotificationPriority.LOW,
        title: 'New company added',
        body: entity.companyName
          ? `"${entity.companyName}" was added to your companies.`
          : 'A new company was added.',
        entityType: 'company',
        entityId: entity.companyId ?? null,
      };

    case 'DEAL_CREATED':
      return {
        userId: entity.ownerId ?? triggeredById,
        type: NotificationType.DEAL_CREATED,
        priority: NotificationPriority.MEDIUM,
        title: 'New deal created',
        body: entity.dealName
          ? `"${entity.dealName}" was added to the pipeline.`
          : 'A new deal was created.',
        entityType: 'deal',
        entityId: entity.dealId ?? null,
      };

    case 'DEAL_STAGE_CHANGED': {
      const recipient = entity.ownerId ?? triggeredById;
      const dealLabel = entity.dealName ? `"${entity.dealName}"` : 'A deal';

      if (entity.isWon) {
        return {
          userId: recipient,
          type: NotificationType.DEAL_WON,
          priority: NotificationPriority.HIGH,
          title: 'Deal won',
          body: `${dealLabel} was marked as won.`,
          entityType: 'deal',
          entityId: entity.dealId ?? null,
        };
      }
      if (entity.isLost) {
        return {
          userId: recipient,
          type: NotificationType.DEAL_LOST,
          priority: NotificationPriority.HIGH,
          title: 'Deal lost',
          body: `${dealLabel} was marked as lost.`,
          entityType: 'deal',
          entityId: entity.dealId ?? null,
        };
      }
      return {
        userId: recipient,
        type: NotificationType.DEAL_MOVED,
        priority: NotificationPriority.LOW,
        title: 'Deal moved',
        body: entity.stageName
          ? `${dealLabel} moved to ${entity.stageName}.`
          : `${dealLabel} moved to a new stage.`,
        entityType: 'deal',
        entityId: entity.dealId ?? null,
      };
    }

    default:
      // DEAL_UPDATED and any future WorkflowEvent this sprint's brief
      // never named — WorkflowsService still reacts to it, but no
      // Notification is created for it.
      return null;
  }
}

/** The 10 notification-only events — see notification-event.interface.ts. */
export function formatNotificationEvent(
  payload: NotificationEventPayload,
): FormattedNotification {
  const { userId, entityType = null, entityId = null, context } = payload;
  const str = (key: string): string =>
    typeof context[key] === 'string' ? context[key] : '';
  const num = (key: string): number =>
    typeof context[key] === 'number' ? context[key] : 0;

  switch (payload.event) {
    case 'WORKFLOW_EXECUTED':
      return {
        userId,
        type: NotificationType.WORKFLOW_EXECUTED,
        priority: NotificationPriority.LOW,
        title: 'Workflow ran',
        body: `"${str('workflowName')}" ran ${num('actionCount')} action(s) successfully.`,
        entityType,
        entityId,
      };

    case 'WORKFLOW_FAILED':
      return {
        userId,
        type: NotificationType.WORKFLOW_FAILED,
        priority: NotificationPriority.HIGH,
        title: 'Workflow failed',
        body: `"${str('workflowName')}" had one or more actions fail to run.`,
        entityType,
        entityId,
      };

    case 'AI_SUMMARY_GENERATED':
      return {
        userId,
        type: NotificationType.AI_SUMMARY_GENERATED,
        priority: NotificationPriority.LOW,
        title: 'AI summary ready',
        body: `Your ${str('entityLabel') || 'record'} summary has been generated.`,
        entityType,
        entityId,
      };

    case 'AI_SALES_GENERATED':
      return {
        userId,
        type: NotificationType.AI_SALES_GENERATED,
        priority: NotificationPriority.LOW,
        title: 'AI sales insight ready',
        body: `${str('kind') || 'A sales insight'} has been generated.`,
        entityType,
        entityId,
      };

    case 'RAG_DOCUMENT_UPLOADED':
      return {
        userId,
        type: NotificationType.RAG_DOCUMENT_UPLOADED,
        priority: NotificationPriority.LOW,
        title: 'Document uploaded',
        body: `"${str('fileName')}" was added to your knowledge base.`,
        entityType,
        entityId,
      };

    case 'CHAT_CONVERSATION_STARTED':
      return {
        userId,
        type: NotificationType.CHAT_CONVERSATION_STARTED,
        priority: NotificationPriority.LOW,
        title: 'New conversation started',
        body: `"${str('title')}"`,
        entityType,
        entityId,
      };

    case 'AGENT_TOOL_EXECUTED':
      return {
        userId,
        type: NotificationType.AGENT_TOOL_EXECUTED,
        priority: NotificationPriority.MEDIUM,
        title: 'Agent action completed',
        body: `The assistant ran "${str('toolName')}".`,
        entityType,
        entityId,
      };

    case 'EMAIL_RECEIVED':
      return {
        userId,
        type: NotificationType.EMAIL_RECEIVED,
        priority: NotificationPriority.MEDIUM,
        title: 'New email received',
        body: `From ${str('fromAddress')}: "${str('subject') || '(no subject)'}"`,
        entityType,
        entityId,
      };

    case 'EMAIL_SENT':
      return {
        userId,
        type: NotificationType.EMAIL_SENT,
        priority: NotificationPriority.LOW,
        title: 'Email sent',
        body: `To ${str('toAddress')}: "${str('subject') || '(no subject)'}"`,
        entityType,
        entityId,
      };

    case 'EMAIL_SYNC_FAILED':
      return {
        userId,
        type: NotificationType.EMAIL_SYNC_FAILED,
        priority: NotificationPriority.URGENT,
        title: 'Email sync failed',
        body: `${str('emailAddress')}: ${str('reason') || 'Could not sync this mailbox.'}`,
        entityType,
        entityId,
      };

    case 'LEAD_CONVERTED':
      return {
        userId,
        type: NotificationType.LEAD_CONVERTED,
        priority: NotificationPriority.MEDIUM,
        title: 'Lead converted',
        body: `"${str('contactName')}" was converted to an active contact.`,
        entityType,
        entityId,
      };
  }
}
