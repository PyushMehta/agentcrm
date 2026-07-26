import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsRepository } from './repositories/notifications.repository';
import {
  formatNotificationEvent,
  formatWorkflowTriggeredNotification,
} from './formatting/notification-formatter.util';
import type { WorkflowEventPayload } from '../workflows/interfaces/workflow-event.interface';
import type { NotificationEventPayload } from './interfaces/notification-event.interface';

/**
 * Creates Notification rows by reacting to domain events over the same
 * global `EventEmitter2` bus Sprint 10's `WorkflowsService` already
 * listens on — see docs/04_ARCHITECTURE.md §"Event-driven architecture
 * (internal)", which names "sending a Notification" as its own example
 * of a side effect that belongs here, not hard-coded into the
 * triggering Service. This is the ONLY class in this module that writes
 * a Notification; `NotificationsService` (the CRUD side) never creates
 * one.
 *
 * Two event families, two listener groups:
 *
 * 1. The 4 CRM-entity events Sprint 10 already emits
 *    (`CONTACT_CREATED`/`COMPANY_CREATED`/`DEAL_CREATED`/
 *    `DEAL_STAGE_CHANGED`) — reused as-is, no changes to
 *    ContactsService/CompaniesService/DealsService were needed.
 *    `WorkflowsService.handleEvent` and this class's
 *    `handleWorkflowTriggeredEvent` are two independent listeners on the
 *    exact same emitted event, which `EventEmitter2` supports natively.
 * 2. The 10 notification-only events this sprint adds emission calls
 *    for — see `interfaces/notification-event.interface.ts`.
 *
 * Every method is wrapped in try/catch and never rethrows — same
 * "automation failures must never break the CRM" rule
 * `WorkflowsService.handleEvent` already follows: a bug in notification
 * formatting must never turn a successful Deal/Email/Chat action into a
 * failed HTTP request.
 */
@Injectable()
export class NotificationDeliveryService {
  private readonly logger = new Logger(NotificationDeliveryService.name);

  constructor(
    private readonly notificationsRepository: NotificationsRepository,
  ) {}

  @OnEvent('CONTACT_CREATED')
  @OnEvent('COMPANY_CREATED')
  @OnEvent('DEAL_CREATED')
  @OnEvent('DEAL_STAGE_CHANGED')
  async handleWorkflowTriggeredEvent(
    payload: WorkflowEventPayload,
  ): Promise<void> {
    try {
      const formatted = formatWorkflowTriggeredNotification(payload);
      if (!formatted) return;

      await this.notificationsRepository.create({
        organizationId: payload.organizationId,
        ...formatted,
      });
    } catch (err) {
      this.logger.error(
        `notification delivery failed event=${payload.event} org=${payload.organizationId} error=${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  @OnEvent('WORKFLOW_EXECUTED')
  @OnEvent('WORKFLOW_FAILED')
  @OnEvent('AI_SUMMARY_GENERATED')
  @OnEvent('AI_SALES_GENERATED')
  @OnEvent('RAG_DOCUMENT_UPLOADED')
  @OnEvent('CHAT_CONVERSATION_STARTED')
  @OnEvent('AGENT_TOOL_EXECUTED')
  @OnEvent('EMAIL_RECEIVED')
  @OnEvent('EMAIL_SENT')
  @OnEvent('EMAIL_SYNC_FAILED')
  @OnEvent('LEAD_CONVERTED')
  async handleNotificationEvent(
    payload: NotificationEventPayload,
  ): Promise<void> {
    try {
      const formatted = formatNotificationEvent(payload);
      await this.notificationsRepository.create({
        organizationId: payload.organizationId,
        ...formatted,
      });
    } catch (err) {
      this.logger.error(
        `notification delivery failed event=${payload.event} org=${payload.organizationId} error=${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
