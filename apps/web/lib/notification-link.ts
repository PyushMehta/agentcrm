import type { Notification } from '@agentcrm/types';

/**
 * Maps a Notification's polymorphic `entityType`/`entityId` (see
 * schema.prisma's Notification comment) to a frontend route, when one
 * exists. Returns `null` for entity types with no per-record detail page
 * (`workflow`, `emailAccount`) or no `entityId` at all — callers render
 * a plain (non-clickable) row in that case rather than a dead link.
 */
export function notificationLink(notification: Notification): string | null {
  const { entityType, entityId } = notification;
  if (!entityId) return null;

  switch (entityType) {
    case 'contact':
      return `/contacts/${entityId}`;
    case 'company':
      return `/companies/${entityId}`;
    case 'deal':
      return `/deals/${entityId}`;
    case 'pipeline':
      return `/pipelines/${entityId}`;
    case 'activity':
      return `/activities/${entityId}`;
    case 'document':
      return `/knowledge-base/${entityId}`;
    case 'emailMessage':
      return `/email/messages/${entityId}`;
    default:
      return null;
  }
}
