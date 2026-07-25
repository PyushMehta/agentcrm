import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { WORKFLOW_EVENTS } from '@agentcrm/types';

function parseBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

export class QueryWorkflowsDto {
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
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(WORKFLOW_EVENTS, {
    message: `event must be one of: ${WORKFLOW_EVENTS.join(', ')}`,
  })
  event?: (typeof WORKFLOW_EVENTS)[number];

  @IsOptional()
  @Transform(({ value }) => parseBoolean(value))
  @IsBoolean()
  enabled?: boolean;
}
