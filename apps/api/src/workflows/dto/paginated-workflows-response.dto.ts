import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { WorkflowResponseDto } from './workflow-response.dto';

export class PaginatedWorkflowsResponseDto implements PaginatedResult<WorkflowResponseDto> {
  data!: WorkflowResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: WorkflowResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedWorkflowsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedWorkflowsResponseDto();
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
