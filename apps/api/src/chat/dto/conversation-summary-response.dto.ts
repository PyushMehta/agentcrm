import type { ConversationSummary } from '@agentcrm/types';
import type { ConversationWithCount } from '../repositories/conversations.repository';

export class ConversationSummaryResponseDto implements ConversationSummary {
  id!: string;
  title!: string;
  messageCount!: number;
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(
    conversation: ConversationWithCount,
  ): ConversationSummaryResponseDto {
    const dto = new ConversationSummaryResponseDto();
    dto.id = conversation.id;
    dto.title = conversation.title;
    dto.messageCount = conversation._count.messages;
    dto.createdAt = conversation.createdAt.toISOString();
    dto.updatedAt = conversation.updatedAt.toISOString();
    return dto;
  }
}
