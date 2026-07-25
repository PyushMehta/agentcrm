import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ACTIVITY_TYPES } from '@agentcrm/types';

/** Query params for GET /contacts/:id/timeline and GET
 * /companies/:id/timeline. Narrower than QueryActivitiesDto — no
 * `search`/`sortBy` (a timeline is always newest-`occurredAt`-first for
 * one fixed Contact or Company) and no `contactId`/`companyId` (that
 * comes from the route param, not the query string). Supports exactly
 * the four filters the sprint's Timeline requirements name: Activity
 * Type, User, Date Range, Pinned. */
function parseBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

export class QueryTimelineDto {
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
  @IsIn(ACTIVITY_TYPES, {
    message: `type must be one of: ${ACTIVITY_TYPES.join(', ')}`,
  })
  type?: (typeof ACTIVITY_TYPES)[number];

  @IsOptional()
  @IsUUID('4', { message: 'createdById must be a valid UUID.' })
  createdById?: string;

  @IsOptional()
  @IsISO8601()
  occurredFrom?: string;

  @IsOptional()
  @IsISO8601()
  occurredTo?: string;

  @IsOptional()
  @Transform(({ value }) => parseBoolean(value))
  @IsBoolean()
  pinned?: boolean;
}
