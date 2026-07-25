import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { NotificationResponseDto } from './notification-response.dto';

export class PaginatedNotificationsResponseDto implements PaginatedResult<NotificationResponseDto> {
  data!: NotificationResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: NotificationResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedNotificationsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedNotificationsResponseDto();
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
