import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { EmailMessageResponseDto } from './email-message-response.dto';

export class PaginatedEmailMessagesResponseDto implements PaginatedResult<EmailMessageResponseDto> {
  data!: EmailMessageResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: EmailMessageResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedEmailMessagesResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedEmailMessagesResponseDto();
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
