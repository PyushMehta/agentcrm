import { Type } from 'class-transformer';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { MERGE_ENTITY_TYPES } from '@agentcrm/types';

class MergeStrategyDto {
  // Not deeply validated key-by-key — like Sprint 17's `customFields`,
  // the field NAMES are dynamic (they're whatever Contact/Company/Deal
  // fields exist), so only the shape ("an object") is checked here;
  // `resolveFieldWinner` (field-merge-strategy.util.ts) safely defaults
  // to `'target'` for any unrecognized or missing key.
  @IsOptional()
  @IsObject()
  fields?: Record<string, 'source' | 'target'>;

  @IsOptional()
  @IsIn(['source', 'target', 'merge'])
  customFields?: 'source' | 'target' | 'merge';

  @IsOptional()
  @IsIn(['union', 'source', 'target'])
  tags?: 'union' | 'source' | 'target';
}

export class MergeRequestDto {
  @IsIn(MERGE_ENTITY_TYPES, {
    message: `entityType must be one of: ${MERGE_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof MERGE_ENTITY_TYPES)[number];

  @IsUUID('4', { message: 'sourceId must be a valid UUID.' })
  sourceId!: string;

  @IsUUID('4', { message: 'targetId must be a valid UUID.' })
  targetId!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => MergeStrategyDto)
  mergeStrategy?: MergeStrategyDto;
}
