import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { PipelineResponseDto } from './pipeline-response.dto';

export class PaginatedPipelinesResponseDto implements PaginatedResult<PipelineResponseDto> {
  data!: PipelineResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: PipelineResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedPipelinesResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedPipelinesResponseDto();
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
