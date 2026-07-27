import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { MERGE_ENTITY_TYPES, DETECTION_METHODS } from '@agentcrm/types';

export class DetectDuplicatesRequestDto {
  @IsIn(MERGE_ENTITY_TYPES, {
    message: `entityType must be one of: ${MERGE_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof MERGE_ENTITY_TYPES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  scoreThreshold?: number;

  @IsOptional()
  @IsIn(DETECTION_METHODS, {
    message: `method must be one of: ${DETECTION_METHODS.join(', ')}`,
  })
  method?: (typeof DETECTION_METHODS)[number];

  // Scopes a scan to pairs involving one specific record — powers the
  // "Check for duplicates" button on a Contact/Company/Deal detail page.
  @IsOptional()
  @IsUUID('4', { message: 'recordId must be a valid UUID.' })
  recordId?: string;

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
