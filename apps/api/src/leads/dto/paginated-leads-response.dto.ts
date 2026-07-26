import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { LeadResponseDto } from './lead-response.dto';

export class PaginatedLeadsResponseDto implements PaginatedResult<LeadResponseDto> {
  data!: LeadResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: LeadResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedLeadsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedLeadsResponseDto();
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
