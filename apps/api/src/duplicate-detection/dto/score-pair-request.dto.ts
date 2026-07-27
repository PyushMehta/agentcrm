import { IsIn, IsUUID } from 'class-validator';
import { MERGE_ENTITY_TYPES } from '@agentcrm/types';

export class ScorePairRequestDto {
  @IsIn(MERGE_ENTITY_TYPES, {
    message: `entityType must be one of: ${MERGE_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof MERGE_ENTITY_TYPES)[number];

  @IsUUID('4', { message: 'id1 must be a valid UUID.' })
  id1!: string;

  @IsUUID('4', { message: 'id2 must be a valid UUID.' })
  id2!: string;
}
