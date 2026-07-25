import type { Conversation as ConversationShape } from '@agentcrm/types';
import type { Conversation, ConversationMessage } from '@prisma/client';
import { ConversationMessageResponseDto } from './conversation-message-response.dto';

/** `GET /chat/conversations/:id` — full turn-by-turn history, matching
 * `Document`'s "Summary for lists / full shape for detail" convention
 * (Sprint 9). `messageCount` is derived from the loaded `messages` array
 * itself here rather than a separate `_count` query, since this DTO
 * already has every message in hand. */
export class ConversationResponseDto implements ConversationShape {
  id!: string;
  title!: string;
  messageCount!: number;
  messages!: ConversationMessageResponseDto[];
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(
    conversation: Conversation,
    messages: ConversationMessage[],
  ): ConversationResponseDto {
    const dto = new ConversationResponseDto();
    dto.id = conversation.id;
    dto.title = conversation.title;
    dto.messages = messages.map((m) =>
      ConversationMessageResponseDto.fromEntity(m),
    );
    dto.messageCount = dto.messages.length;
    dto.createdAt = conversation.createdAt.toISOString();
    dto.updatedAt = conversation.updatedAt.toISOString();
    return dto;
  }
}
