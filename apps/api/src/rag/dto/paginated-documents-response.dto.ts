import type { PaginatedResult, PaginationMeta } from '@agentcrm/types';
import { DocumentSummaryResponseDto } from './document-response.dto';

export class PaginatedDocumentsResponseDto implements PaginatedResult<DocumentSummaryResponseDto> {
  data!: DocumentSummaryResponseDto[];
  meta!: PaginationMeta;

  static build(
    data: DocumentSummaryResponseDto[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedDocumentsResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedDocumentsResponseDto();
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
