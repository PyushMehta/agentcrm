import { IsIn } from 'class-validator';
import { MERGE_ENTITY_TYPES } from '@agentcrm/types';

export class QueryDetectionRulesDto {
  @IsIn(MERGE_ENTITY_TYPES, {
    message: `entityType must be one of: ${MERGE_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof MERGE_ENTITY_TYPES)[number];
}
