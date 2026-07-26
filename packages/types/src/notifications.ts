/**
 * Notification shapes shared between apps/api (Notifications module) and
 * apps/web (Notifications page, notification bell) — see
 * docs/PRODUCT_STRUCTURE.md §3. Same conventions as email.ts: plain
 * types, not the source of validation truth (that's apps/api's
 * class-validator DTOs); `NotificationType`/`NotificationPriority`
 * mirror the enums declared in prisma/schema.prisma.
 */
import type { SortOrder } from './common';

export const NOTIFICATION_TYPES = [
  'DEAL_CREATED',
  'DEAL_MOVED',
  'DEAL_WON',
  'DEAL_LOST',
  'COMPANY_CREATED',
  'CONTACT_CREATED',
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
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_PRIORITIES = [
  'LOW',
  'MEDIUM',
  'HIGH',
  'URGENT',
] as const;
export type NotificationPriority = (typeof NOTIFICATION_PRIORITIES)[number];

export interface Notification {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  priority: NotificationPriority;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export type NotificationSortOrder = SortOrder;

export interface NotificationsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  type?: NotificationType;
  priority?: NotificationPriority;
  isRead?: boolean;
}

export interface MarkAllReadResult {
  markedCount: number;
}
