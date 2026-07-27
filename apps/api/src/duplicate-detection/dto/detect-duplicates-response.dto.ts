import type {
  DuplicateMatch,
  MergeableRecord,
  PaginatedResult,
  PaginationMeta,
} from '@agentcrm/types';

export class DuplicateMatchResponseDto implements DuplicateMatch {
  id1!: string;
  id2!: string;
  record1!: MergeableRecord;
  record2!: MergeableRecord;
  aiScore!: number | null;
  rulesScore!: number | null;
  combinedScore!: number;
  reasoning!: string;
  matchedFields!: string[];

  static build(match: DuplicateMatch): DuplicateMatchResponseDto {
    const dto = new DuplicateMatchResponseDto();
    Object.assign(dto, match);
    return dto;
  }
}

export class PaginatedDuplicateMatchesResponseDto implements PaginatedResult<DuplicateMatchResponseDto> {
  data!: DuplicateMatchResponseDto[];
  meta!: PaginationMeta;

  static build(
    matches: DuplicateMatch[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedDuplicateMatchesResponseDto {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const dto = new PaginatedDuplicateMatchesResponseDto();
    dto.data = matches.map((match) => DuplicateMatchResponseDto.build(match));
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
