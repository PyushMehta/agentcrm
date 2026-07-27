import { Injectable } from '@nestjs/common';
import {
  Notification,
  NotificationPriority,
  NotificationType,
  Prisma,
} from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionClient,
} from '../../prisma/prisma.service';

export interface CreateNotificationData {
  organizationId: string;
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  priority: NotificationPriority;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface NotificationFilters {
  search?: string;
  type?: NotificationType;
  priority?: NotificationPriority;
  /** `undefined` = both; `true` = `readAt IS NOT NULL`; `false` = `readAt IS NULL`. */
  isRead?: boolean;
}

/**
 * The only class permitted to query the `notifications` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method requires both
 * `organizationId` AND `userId` (a Notification is exactly as
 * user-private as an EmailAccount/Conversation — see schema.prisma's
 * class comment) and applies both in the WHERE clause itself.
 */
@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    userId: string,
    filters: NotificationFilters,
  ): Prisma.NotificationWhereInput {
    const where: Prisma.NotificationWhereInput = { organizationId, userId };

    if (filters.type) {
      where.type = filters.type;
    }
    if (filters.priority) {
      where.priority = filters.priority;
    }
    if (filters.isRead === true) {
      where.readAt = { not: null };
    } else if (filters.isRead === false) {
      where.readAt = null;
    }
    if (filters.search) {
      const contains = {
        contains: filters.search,
        mode: 'insensitive',
      } as const;
      where.OR = [{ title: contains }, { body: contains }];
    }

    return where;
  }

  create(
    data: CreateNotificationData,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Notification> {
    return client.notification.create({
      data: {
        ...data,
        // Prisma's `InputJsonValue` union doesn't structurally accept a
        // plain `Record<string, unknown>` even though it's valid JSON at
        // runtime — same cast AgentService already uses for tool-result
        // metadata (see agent.service.ts).
        metadata: data.metadata as unknown as Prisma.InputJsonValue,
      },
    });
  }

  findById(
    id: string,
    organizationId: string,
    userId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Notification | null> {
    return client.notification.findFirst({
      where: { id, organizationId, userId },
    });
  }

  async findManyPaginated(
    organizationId: string,
    userId: string,
    filters: NotificationFilters,
    page: number,
    limit: number,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<{ items: Notification[]; total: number }> {
    const where = this.buildWhere(organizationId, userId, filters);

    const [items, total] = await Promise.all([
      client.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      client.notification.count({ where }),
    ]);

    return { items, total };
  }

  /** Backs the unread badge — a single indexed `COUNT`, not a fetch of
   * every unread row just to measure its length. */
  countUnread(
    organizationId: string,
    userId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<number> {
    return client.notification.count({
      where: { organizationId, userId, readAt: null },
    });
  }

  markRead(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Notification> {
    return client.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });
  }

  /** Only touches rows that are actually unread — an already-read
   * notification's `readAt` (the moment it was first read) is never
   * overwritten by a later "mark all read" call. */
  async markAllRead(
    organizationId: string,
    userId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.notification.updateMany({
      where: { organizationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return result.count;
  }

  /** A real delete, not a soft delete — see schema.prisma's Notification
   * class comment ("No notification history table"). */
  delete(
    id: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<Notification> {
    return client.notification.delete({ where: { id } });
  }

  /** Sprint 18 (Duplicate Detection & Merge) — repoints every
   * Notification's polymorphic `entityId` (for the matching lowercase
   * `entityType` — see `notification-formatter.util.ts`'s literal
   * `'contact'`/`'company'`/`'deal'` values) from the record being
   * merged away to the one it's merged into, across every User in the
   * Organization (a Notification is user-private, but a merge fixes up
   * historical references for everyone who has one, not just the
   * merging User). */
  async reassignReferences(
    organizationId: string,
    entityType: string,
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.notification.updateMany({
      where: { organizationId, entityType, entityId: sourceId },
      data: { entityId: targetId },
    });
    return result.count;
  }

  /** Sprint 18 — the read-only count behind a merge preview's "N
   * notifications affected." */
  countReferences(
    organizationId: string,
    entityType: string,
    sourceId: string,
  ): Promise<number> {
    return this.prisma.notification.count({
      where: { organizationId, entityType, entityId: sourceId },
    });
  }
}
