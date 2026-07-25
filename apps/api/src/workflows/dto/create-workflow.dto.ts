import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { WORKFLOW_EVENTS } from '@agentcrm/types';
import { CreateWorkflowActionDto } from './create-workflow-action.dto';
import { CreateWorkflowConditionDto } from './create-workflow-condition.dto';

export class CreateWorkflowDto {
  @IsString()
  @MinLength(1, { message: 'Name is required.' })
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsIn(WORKFLOW_EVENTS, {
    message: `event must be one of: ${WORKFLOW_EVENTS.join(', ')}`,
  })
  event!: (typeof WORKFLOW_EVENTS)[number];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  // A single optional {field, value} equality check — see
  // prisma/schema.prisma's Workflow comment for why not an arbitrary
  // rule tree.
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateWorkflowConditionDto)
  condition?: CreateWorkflowConditionDto;

  @IsArray()
  @ArrayMinSize(1, { message: 'A workflow needs at least one action.' })
  @ArrayMaxSize(10, { message: 'A workflow may have at most 10 actions.' })
  @ValidateNested({ each: true })
  @Type(() => CreateWorkflowActionDto)
  actions!: CreateWorkflowActionDto[];
}
