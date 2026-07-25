import { Injectable } from '@nestjs/common';
import {
  ConversationMessage,
  ConversationMessageRole,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface CreateConversationMessageData {
  conversationId: string;
  role: ConversationMessageRole;
  content: string;
  metadata?: Prisma.InputJsonValue;
}

/**
 * The only class permitted to query the `conversation_messages` table —
 * see docs/04_ARCHITECTURE.md §4 (Repositories). No `organizationId`
 * parameter on any method here (see the Prisma schema's
 * ConversationMessage comment for why) — every caller is
 * `ConversationsService`/`ChatService`, which have already resolved and
 * org/user-scoped the parent `Conversation` before ever reaching this
 * repository.
 */
@Injectable()
export class ConversationMessagesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: CreateConversationMessageData): Promise<ConversationMessage> {
    return this.prisma.conversationMessage.create({
      data: {
        conversationId: data.conversationId,
        role: data.role,
        content: data.content,
        metadata: data.metadata,
      },
    });
  }

  findAll(conversationId: string): Promise<ConversationMessage[]> {
    return this.prisma.conversationMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** The last `limit` messages, oldest-first — the exact shape
   * `format-conversation-history.util.ts` needs to render the prompt's
   * `{{history}}` variable. Fetched newest-first (to actually apply the
   * limit against the tail of the conversation) then reversed. */
  async findRecent(
    conversationId: string,
    limit: number,
  ): Promise<ConversationMessage[]> {
    const messages = await this.prisma.conversationMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return messages.reverse();
  }

  findLast(conversationId: string): Promise<ConversationMessage | null> {
    return this.prisma.conversationMessage.findFirst({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
    });
  }

  deleteById(id: string): Promise<ConversationMessage> {
    return this.prisma.conversationMessage.delete({ where: { id } });
  }
}
