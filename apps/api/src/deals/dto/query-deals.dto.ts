import { Type } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DEAL_PRIORITIES, DEAL_STATUSES } from '@agentcrm/types';

const SORT_FIELDS = [
  'name',
  'value',
  'expectedCloseDate',
  'createdAt',
  'probability',
] as const;
const SORT_ORDERS = ['asc', 'desc'] as const;

export class QueryDealsDto {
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

  // Matches Deal name, linked Company name, linked primary Contact name,
  // and owner name — see DealsRepository.buildWhere.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsUUID('4', { message: 'pipelineId must be a valid UUID.' })
  pipelineId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'stageId must be a valid UUID.' })
  stageId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'ownerId must be a valid UUID.' })
  ownerId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'companyId must be a valid UUID.' })
  companyId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'primaryContactId must be a valid UUID.' })
  primaryContactId?: string;

  @IsOptional()
  @IsIn(DEAL_PRIORITIES, {
    message: `priority must be one of: ${DEAL_PRIORITIES.join(', ')}`,
  })
  priority?: (typeof DEAL_PRIORITIES)[number];

  @IsOptional()
  @IsIn(DEAL_STATUSES, {
    message: `status must be one of: ${DEAL_STATUSES.join(', ')}`,
  })
  status?: (typeof DEAL_STATUSES)[number];

  @IsOptional()
  @IsISO8601()
  expectedCloseFrom?: string;

  @IsOptional()
  @IsISO8601()
  expectedCloseTo?: string;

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
