import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { DealResponseDto } from './deal-response.dto';

export class PaginatedDealsResponseDto implements PaginatedResult<DealResponseDto> {
  data!: DealResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: DealResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedDealsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedDealsResponseDto();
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
