import { Injectable, NotFoundException } from '@nestjs/common';
import type { PrismaTransactionClient } from '../prisma/prisma.service';
import {
  NotificationFilters,
  NotificationsRepository,
} from './repositories/notifications.repository';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import { NotificationResponseDto } from './dto/notification-response.dto';
import { PaginatedNotificationsResponseDto } from './dto/paginated-notifications-response.dto';

/**
 * Thin orchestrator for the read/write side of Notifications — list,
 * unread list, mark-read, mark-all-read, delete. Never creates a
 * Notification itself; that's `NotificationDeliveryService`'s job,
 * reacting to domain events. Every method takes `organizationId` AND
 * `userId` explicitly from the authenticated request context, never
 * trusted from anywhere else — same posture as every other Service in
 * this codebase.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly notificationsRepository: NotificationsRepository,
  ) {}

  async findAll(
    organizationId: string,
    userId: string,
    query: QueryNotificationsDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    const filters: NotificationFilters = {
      search: query.search,
      type: query.type,
      priority: query.priority,
      isRead: query.isRead,
    };

    const { items, total } =
      await this.notificationsRepository.findManyPaginated(
        organizationId,
        userId,
        filters,
        query.page,
        query.limit,
      );

    return PaginatedNotificationsResponseDto.build(
      items.map((item) => NotificationResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  /** GET /notifications/unread — identical query shape to `findAll`, with
   * `isRead` forced to `false` regardless of what the client sent, so
   * this route can never accidentally return read notifications. */
  async findUnread(
    organizationId: string,
    userId: string,
    query: QueryNotificationsDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    return this.findAll(organizationId, userId, { ...query, isRead: false });
  }

  async markRead(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<NotificationResponseDto> {
    await this.assertOwned(id, organizationId, userId);
    const updated = await this.notificationsRepository.markRead(id);
    return NotificationResponseDto.fromEntity(updated);
  }

  async markAllRead(
    organizationId: string,
    userId: string,
  ): Promise<{ markedCount: number }> {
    const markedCount = await this.notificationsRepository.markAllRead(
      organizationId,
      userId,
    );
    return { markedCount };
  }

  async remove(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    await this.assertOwned(id, organizationId, userId);
    await this.notificationsRepository.delete(id);
  }

  /** Used by MergeService (Sprint 18) — every Notification pointing at
   * the record being merged away (via the polymorphic `entityType`/
   * `entityId` pair — see schema.prisma's Notification comment) is
   * repointed at the record it's merged into, for every User in the
   * Organization. `entityType` is passed lowercase (`'contact'`/
   * `'company'`/`'deal'`) to match `notification-formatter.util.ts`'s
   * literal values — never the uppercase `MergeEntityType` enum. */
  async reassignEntityReferences(
    organizationId: string,
    entityType: 'contact' | 'company' | 'deal',
    sourceId: string,
    targetId: string,
    client: PrismaTransactionClient,
  ): Promise<void> {
    await this.notificationsRepository.reassignReferences(
      organizationId,
      entityType,
      sourceId,
      targetId,
      client,
    );
  }

  /** Used by MergeService (Sprint 18) for a merge preview's "N
   * notifications affected" count. */
  countEntityReferences(
    organizationId: string,
    entityType: 'contact' | 'company' | 'deal',
    sourceId: string,
  ): Promise<number> {
    return this.notificationsRepository.countReferences(
      organizationId,
      entityType,
      sourceId,
    );
  }

  private async assertOwned(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    const notification = await this.notificationsRepository.findById(
      id,
      organizationId,
      userId,
    );
    if (!notification) {
      throw new NotFoundException(`Notification ${id} was not found.`);
    }
  }
}
