import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CONTACT_SOURCES, CONTACT_STATUSES } from '@agentcrm/types';

const SORT_FIELDS = ['leadScore', 'createdAt', 'name'] as const;
const SORT_ORDERS = ['asc', 'desc'] as const;

export class QueryLeadsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: 'limit cannot exceed 100.' })
  limit: number = 20;

  // Matches against firstName, lastName, and email — see
  // LeadsRepository.buildWhere.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  // Defaults to LEAD in LeadsService if omitted — see QueryLeadsDto's
  // doc comment on LeadFilters.
  @IsOptional()
  @IsIn(CONTACT_STATUSES, {
    message: `status must be one of: ${CONTACT_STATUSES.join(', ')}`,
  })
  status?: (typeof CONTACT_STATUSES)[number];

  @IsOptional()
  @IsIn(CONTACT_SOURCES, {
    message: `source must be one of: ${CONTACT_SOURCES.join(', ')}`,
  })
  source?: (typeof CONTACT_SOURCES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  scoreMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  scoreMax?: number;

  @IsOptional()
  @IsIn(SORT_FIELDS, {
    message: `sortBy must be one of: ${SORT_FIELDS.join(', ')}`,
  })
  sortBy: (typeof SORT_FIELDS)[number] = 'leadScore';

  @IsOptional()
  @IsIn(SORT_ORDERS, {
    message: `sortOrder must be one of: ${SORT_ORDERS.join(', ')}`,
  })
  sortOrder: (typeof SORT_ORDERS)[number] = 'desc';
}
