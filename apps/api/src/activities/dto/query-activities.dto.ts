import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ACTIVITY_STATUSES,
  ACTIVITY_TYPES,
  ACTIVITY_VISIBILITIES,
} from '@agentcrm/types';

const SORT_FIELDS = ['occurredAt', 'createdAt', 'title'] as const;
const SORT_ORDERS = ['asc', 'desc'] as const;

/** Query params always arrive as strings — this runs before validation
 * via class-transformer's @Transform, same pattern as Sprint 2's
 * splitCommaList in query-contacts.dto.ts. */
function parseBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

export class QueryActivitiesDto {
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

  // Matches title, content, creator name, linked Contact name, and linked
  // Company name — see ActivitiesRepository.buildWhere.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(ACTIVITY_TYPES, {
    message: `type must be one of: ${ACTIVITY_TYPES.join(', ')}`,
  })
  type?: (typeof ACTIVITY_TYPES)[number];

  @IsOptional()
  @IsIn(ACTIVITY_STATUSES, {
    message: `status must be one of: ${ACTIVITY_STATUSES.join(', ')}`,
  })
  status?: (typeof ACTIVITY_STATUSES)[number];

  @IsOptional()
  @IsIn(ACTIVITY_VISIBILITIES, {
    message: `visibility must be one of: ${ACTIVITY_VISIBILITIES.join(', ')}`,
  })
  visibility?: (typeof ACTIVITY_VISIBILITIES)[number];

  @IsOptional()
  @Transform(({ value }) => parseBoolean(value))
  @IsBoolean()
  pinned?: boolean;

  @IsOptional()
  @IsUUID('4', { message: 'contactId must be a valid UUID.' })
  contactId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'companyId must be a valid UUID.' })
  companyId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'dealId must be a valid UUID.' })
  dealId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'createdById must be a valid UUID.' })
  createdById?: string;

  // Fetch one Activity's reply thread instead of the top-level feed — see
  // prisma/schema.prisma's parentActivityId note. Omitted (the default)
  // means "top-level only."
  @IsOptional()
  @IsUUID('4', { message: 'parentActivityId must be a valid UUID.' })
  parentActivityId?: string;

  @IsOptional()
  @IsISO8601()
  occurredFrom?: string;

  @IsOptional()
  @IsISO8601()
  occurredTo?: string;

  @IsOptional()
  @IsIn(SORT_FIELDS, {
    message: `sortBy must be one of: ${SORT_FIELDS.join(', ')}`,
  })
  sortBy: (typeof SORT_FIELDS)[number] = 'occurredAt';

  @IsOptional()
  @IsIn(SORT_ORDERS, {
    message: `sortOrder must be one of: ${SORT_ORDERS.join(', ')}`,
  })
  sortOrder: (typeof SORT_ORDERS)[number] = 'desc';
}
