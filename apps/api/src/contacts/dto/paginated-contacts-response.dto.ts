import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { ContactResponseDto } from './contact-response.dto';

export class PaginatedContactsResponseDto implements PaginatedResult<ContactResponseDto> {
  data!: ContactResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: ContactResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedContactsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedContactsResponseDto();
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
