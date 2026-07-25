import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ACTIVITY_TYPES, WORKFLOW_ACTION_TYPES } from '@agentcrm/types';

/**
 * `title`/`content`/`activityType` are only required (and only
 * meaningful) when `type` is `CREATE_ACTIVITY` — `@ValidateIf` scopes
 * the required-field checks to exactly that case, so a
 * `GENERATE_AI_EMAIL`/`GENERATE_AI_NEXT_ACTION` action can omit them
 * entirely (they take no config — see WorkflowsService.buildActionConfig).
 */
export class CreateWorkflowActionDto {
  @IsIn(WORKFLOW_ACTION_TYPES, {
    message: `type must be one of: ${WORKFLOW_ACTION_TYPES.join(', ')}`,
  })
  type!: (typeof WORKFLOW_ACTION_TYPES)[number];

  @ValidateIf((dto: CreateWorkflowActionDto) => dto.type === 'CREATE_ACTIVITY')
  @IsString()
  @MinLength(1, { message: 'title is required for a Create Activity action.' })
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  content?: string;

  @ValidateIf((dto: CreateWorkflowActionDto) => dto.type === 'CREATE_ACTIVITY')
  @IsIn(ACTIVITY_TYPES, {
    message: `activityType must be one of: ${ACTIVITY_TYPES.join(', ')}`,
  })
  activityType?: (typeof ACTIVITY_TYPES)[number];
}
