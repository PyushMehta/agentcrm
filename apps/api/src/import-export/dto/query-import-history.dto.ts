import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  DATA_IMPORT_ENTITY_TYPES,
  DATA_IMPORT_STATUSES,
} from '@agentcrm/types';

export class QueryImportHistoryDto {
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

  @IsOptional()
  @IsIn(DATA_IMPORT_STATUSES, {
    message: `status must be one of: ${DATA_IMPORT_STATUSES.join(', ')}`,
  })
  status?: (typeof DATA_IMPORT_STATUSES)[number];

  @IsOptional()
  @IsIn(DATA_IMPORT_ENTITY_TYPES, {
    message: `entityType must be one of: ${DATA_IMPORT_ENTITY_TYPES.join(', ')}`,
  })
  entityType?: (typeof DATA_IMPORT_ENTITY_TYPES)[number];
}
