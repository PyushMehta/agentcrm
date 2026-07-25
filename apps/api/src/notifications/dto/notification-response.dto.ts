import type { Notification as NotificationShape } from '@agentcrm/types';
import { Notification } from '@prisma/client';

/**
 * Shapes a Notification for the wire, matching the `Notification`
 * interface shared with the frontend via @agentcrm/types.
 * `entityType`/`entityId` are passed through as-is (already just an
 * untyped polymorphic reference — see schema.prisma) — this DTO's only
 * job is date formatting and enum narrowing, same as every other
 * `*ResponseDto` in this codebase. `metadata` is returned verbatim:
 * never contains anything beyond what NotificationFormatterService put
 * there, which is itself never given raw entity rows — see README.md
 * "Notifications §Security" for why that's tenant-safe by construction.
 */
export class NotificationResponseDto implements NotificationShape {
  id!: string;
  title!: string;
  body!: string;
  type!: NotificationShape['type'];
  priority!: NotificationShape['priority'];
  entityType!: string | null;
  entityId!: string | null;
  readAt!: string | null;
  metadata!: Record<string, unknown> | null;
  createdAt!: string;

  static fromEntity(notification: Notification): NotificationResponseDto {
    const dto = new NotificationResponseDto();
    dto.id = notification.id;
    dto.title = notification.title;
    dto.body = notification.body;
    dto.type = notification.type;
    dto.priority = notification.priority;
    dto.entityType = notification.entityType;
    dto.entityId = notification.entityId;
    dto.readAt = notification.readAt?.toISOString() ?? null;
    dto.metadata =
      (notification.metadata as Record<string, unknown> | null) ?? null;
    dto.createdAt = notification.createdAt.toISOString();
    return dto;
  }
}
