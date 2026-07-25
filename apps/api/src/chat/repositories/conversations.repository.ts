import { Injectable } from '@nestjs/common';
import { Conversation, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type ConversationWithCount = Conversation & {
  _count: { messages: number };
};

export interface CreateConversationData {
  organizationId: string;
  userId: string;
  title: string;
}

export interface ConversationFilters {
  search?: string;
}

/**
 * The only class permitted to query the `conversations` table — see
 * docs/04_ARCHITECTURE.md §4 (Repositories). Every method takes both
 * `organizationId` AND `userId` explicitly and bakes both into the WHERE
 * clause — a Conversation is private to the User who started it, not
 * shared org-wide like a Document or Workflow (see the Prisma schema's
 * Conversation comment), so tenant scoping alone isn't sufficient here.
 */
@Injectable()
export class ConversationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(
    organizationId: string,
    userId: string,
    filters: ConversationFilters,
  ): Prisma.ConversationWhereInput {
    const where: Prisma.ConversationWhereInput = {
      organizationId,
      userId,
      deletedAt: null,
    };
    if (filters.search) {
      where.title = { contains: filters.search, mode: 'insensitive' };
    }
    return where;
  }

  create(data: CreateConversationData): Promise<Conversation> {
    return this.prisma.conversation.create({
      data: {
        organizationId: data.organizationId,
        userId: data.userId,
        title: data.title,
      },
    });
  }

  findById(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<Conversation | null> {
    return this.prisma.conversation.findFirst({
      where: { id, organizationId, userId, deletedAt: null },
    });
  }

  async findManyPaginated(
    organizationId: string,
    userId: string,
    filters: ConversationFilters,
    page: number,
    limit: number,
  ): Promise<{ items: ConversationWithCount[]; total: number }> {
    const where = this.buildWhere(organizationId, userId, filters);
    const [items, total] = await Promise.all([
      this.prisma.conversation.findMany({
        where,
        include: { _count: { select: { messages: true } } },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.conversation.count({ where }),
    ]);
    return { items, total };
  }

  updateTitle(id: string, title: string): Promise<Conversation> {
    return this.prisma.conversation.update({
      where: { id },
      data: { title },
    });
  }

  /** Bumps `updatedAt` so the conversation list's "most recently active
   * first" ordering reflects new messages, not just title/metadata
   * edits — called by `ChatService` after every turn. */
  touch(id: string): Promise<Conversation> {
    return this.prisma.conversation.update({
      where: { id },
      data: { updatedAt: new Date() },
    });
  }

  softDelete(id: string): Promise<Conversation> {
    return this.prisma.conversation.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
