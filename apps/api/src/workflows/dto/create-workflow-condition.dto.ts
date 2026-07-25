import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { WORKFLOW_CONDITION_FIELDS } from '@agentcrm/types';

export class CreateWorkflowConditionDto {
  @IsIn(WORKFLOW_CONDITION_FIELDS, {
    message: `field must be one of: ${WORKFLOW_CONDITION_FIELDS.join(', ')}`,
  })
  field!: (typeof WORKFLOW_CONDITION_FIELDS)[number];

  @IsString()
  @MinLength(1, { message: 'value is required.' })
  @MaxLength(200)
  value!: string;
}
