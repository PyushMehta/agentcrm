import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { CUSTOM_FIELD_ENTITY_TYPES } from '@agentcrm/types';

export class QueryCustomFieldsDto {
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
  limit: number = 50;

  @IsOptional()
  @IsIn(CUSTOM_FIELD_ENTITY_TYPES, {
    message: `entityType must be one of: ${CUSTOM_FIELD_ENTITY_TYPES.join(', ')}`,
  })
  entityType?: (typeof CUSTOM_FIELD_ENTITY_TYPES)[number];
}
