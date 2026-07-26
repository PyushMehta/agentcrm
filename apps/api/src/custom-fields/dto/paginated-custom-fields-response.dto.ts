import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { CustomFieldResponseDto } from './custom-field-response.dto';

export class PaginatedCustomFieldsResponseDto implements PaginatedResult<CustomFieldResponseDto> {
  data!: CustomFieldResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: CustomFieldResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedCustomFieldsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedCustomFieldsResponseDto();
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
