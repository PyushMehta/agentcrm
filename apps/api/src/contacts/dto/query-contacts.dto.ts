import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CONTACT_SOURCES, CONTACT_STATUSES } from '@agentcrm/types';

const SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'firstName',
  'lastName',
] as const;
const SORT_ORDERS = ['asc', 'desc'] as const;

/** Splits a comma-separated query param ("vip,decision-maker") into a
 * trimmed, non-empty string array. Query params always arrive as strings —
 * this runs before validation via class-transformer's @Transform. */
function splitCommaList(value: unknown): string[] | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const items = value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return items.length > 0 ? items : undefined;
}

export class QueryContactsDto {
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

  // Matches against firstName, lastName, email, phone, and the related
  // Company's name — see ContactsRepository.buildWhere.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  // A general-purpose filter, e.g. for a "contacts at this company"
  // widget elsewhere in the UI. GET /companies/:id/contacts (Sprint 3)
  // is the dedicated, company-centric way to ask the same question — see
  // CompaniesService.getContacts.
  @IsOptional()
  @IsUUID('4', { message: 'companyId must be a valid UUID.' })
  companyId?: string;

  @IsOptional()
  @IsIn(CONTACT_STATUSES, {
    message: `status must be one of: ${CONTACT_STATUSES.join(', ')}`,
  })
  status?: (typeof CONTACT_STATUSES)[number];

  @IsOptional()
  @IsIn(CONTACT_SOURCES, {
    message: `source must be one of: ${CONTACT_SOURCES.join(', ')}`,
  })
  source?: (typeof CONTACT_SOURCES)[number];

  // Comma-separated tag names in the query string, e.g. ?tags=vip,lead.
  // A contact matches if it has ANY of the listed tags (OR semantics) —
  // documented explicitly since "AND" is an equally reasonable reading of
  // "filter by tags" and this sprint had to pick one.
  @IsOptional()
  @Transform(({ value }) => splitCommaList(value))
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsIn(SORT_FIELDS, {
    message: `sortBy must be one of: ${SORT_FIELDS.join(', ')}`,
  })
  sortBy: (typeof SORT_FIELDS)[number] = 'createdAt';

  @IsOptional()
  @IsIn(SORT_ORDERS, {
    message: `sortOrder must be one of: ${SORT_ORDERS.join(', ')}`,
  })
  sortOrder: (typeof SORT_ORDERS)[number] = 'desc';
}
