import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { DataImportResponseDto } from './data-import-response.dto';

export class PaginatedDataImportsResponseDto implements PaginatedResult<DataImportResponseDto> {
  data!: DataImportResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: DataImportResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedDataImportsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedDataImportsResponseDto();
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
