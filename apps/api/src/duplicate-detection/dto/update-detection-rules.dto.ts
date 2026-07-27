import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { MERGE_ENTITY_TYPES } from '@agentcrm/types';

export class UpdateDetectionRulesDto {
  @IsIn(MERGE_ENTITY_TYPES, {
    message: `entityType must be one of: ${MERGE_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof MERGE_ENTITY_TYPES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  scoreThreshold?: number;

  @IsOptional()
  @IsBoolean()
  enableAi?: boolean;

  @IsOptional()
  @IsBoolean()
  enableRuleBased?: boolean;
}
