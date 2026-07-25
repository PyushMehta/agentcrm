import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { ConversationSummaryResponseDto } from './conversation-summary-response.dto';

export class PaginatedConversationsResponseDto implements PaginatedResult<ConversationSummaryResponseDto> {
  data!: ConversationSummaryResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: ConversationSummaryResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedConversationsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedConversationsResponseDto();
    dto.data = data;
    dto.meta = {
      total,
      totalPages,
      currentPage: page,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
    return dto;
  }
}
