import { Injectable, NotFoundException } from '@nestjs/common';
import type { Conversation } from '@prisma/client';
import { ConversationsRepository } from './repositories/conversations.repository';
import { ConversationMessagesRepository } from './repositories/conversation-messages.repository';
import { QueryConversationsDto } from './dto/query-conversations.dto';
import { RenameConversationDto } from './dto/rename-conversation.dto';
import { ConversationResponseDto } from './dto/conversation-response.dto';
import { ConversationSummaryResponseDto } from './dto/conversation-summary-response.dto';
import { PaginatedConversationsResponseDto } from './dto/paginated-conversations-response.dto';

/**
 * Owns Conversation CRUD — list, full history, rename, soft-delete.
 * `assertOwned` is the one method `ChatService` also calls directly (a
 * Conversation is private to the User who started it, not just
 * Organization-scoped — see the Prisma schema's Conversation comment —
 * so every access path needs both IDs checked together, not
 * `organizationId` alone).
 */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly conversationsRepository: ConversationsRepository,
    private readonly messagesRepository: ConversationMessagesRepository,
  ) {}

  async findAll(
    organizationId: string,
    userId: string,
    query: QueryConversationsDto,
  ): Promise<PaginatedConversationsResponseDto> {
    const { items, total } =
      await this.conversationsRepository.findManyPaginated(
        organizationId,
        userId,
        { search: query.search },
        query.page,
        query.limit,
      );
    return PaginatedConversationsResponseDto.build(
      items.map((item) => ConversationSummaryResponseDto.fromEntity(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async findOne(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<ConversationResponseDto> {
    const conversation = await this.assertOwned(id, organizationId, userId);
    const messages = await this.messagesRepository.findAll(id);
    return ConversationResponseDto.fromEntity(conversation, messages);
  }

  async rename(
    id: string,
    organizationId: string,
    userId: string,
    dto: RenameConversationDto,
  ): Promise<ConversationResponseDto> {
    await this.assertOwned(id, organizationId, userId);
    const updated = await this.conversationsRepository.updateTitle(
      id,
      dto.title,
    );
    const messages = await this.messagesRepository.findAll(id);
    return ConversationResponseDto.fromEntity(updated, messages);
  }

  async remove(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<void> {
    await this.assertOwned(id, organizationId, userId);
    await this.conversationsRepository.softDelete(id);
  }

  /** Used by `ChatService` before appending/regenerating any message —
   * 404s on a conversation that doesn't exist, belongs to a different
   * Organization, or belongs to a different User within the same
   * Organization, all identically (never leaking which case it was). */
  async assertOwned(
    id: string,
    organizationId: string,
    userId: string,
  ): Promise<Conversation> {
    const conversation = await this.conversationsRepository.findById(
      id,
      organizationId,
      userId,
    );
    if (!conversation) {
      throw new NotFoundException(`Conversation ${id} was not found.`);
    }
    return conversation;
  }
}
