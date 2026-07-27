import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { MERGE_ENTITY_TYPES } from '@agentcrm/types';

export class QueryMergeHistoryDto {
  @IsOptional()
  @IsIn(MERGE_ENTITY_TYPES, {
    message: `entityType must be one of: ${MERGE_ENTITY_TYPES.join(', ')}`,
  })
  entityType?: (typeof MERGE_ENTITY_TYPES)[number];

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
}
