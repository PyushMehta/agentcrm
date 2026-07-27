import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { MergeHistoryResponseDto } from './merge-history.dto';

export class PaginatedMergeHistoryResponseDto implements PaginatedResult<MergeHistoryResponseDto> {
  data!: MergeHistoryResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: MergeHistoryResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedMergeHistoryResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedMergeHistoryResponseDto();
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
