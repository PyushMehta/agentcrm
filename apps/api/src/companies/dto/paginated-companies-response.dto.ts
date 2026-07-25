import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { CompanyResponseDto } from './company-response.dto';

export class PaginatedCompaniesResponseDto implements PaginatedResult<CompanyResponseDto> {
  data!: CompanyResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: CompanyResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedCompaniesResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedCompaniesResponseDto();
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
