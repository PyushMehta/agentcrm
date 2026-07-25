import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { ActivityResponseDto } from './activity-response.dto';

export class PaginatedActivitiesResponseDto implements PaginatedResult<ActivityResponseDto> {
  data!: ActivityResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: ActivityResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedActivitiesResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedActivitiesResponseDto();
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
