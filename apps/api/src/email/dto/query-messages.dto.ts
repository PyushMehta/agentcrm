import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { EMAIL_DIRECTIONS } from '@agentcrm/types';

const SORT_ORDERS = ['asc', 'desc'] as const;

export class QueryEmailMessagesDto {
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

  // Matches against subject, fromAddress, and bodyText — see
  // EmailMessagesRepository.buildWhere.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsUUID('4', { message: 'emailAccountId must be a valid UUID.' })
  emailAccountId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'contactId must be a valid UUID.' })
  contactId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'companyId must be a valid UUID.' })
  companyId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(998)
  threadId?: string;

  @IsOptional()
  @IsIn(EMAIL_DIRECTIONS, {
    message: `direction must be one of: ${EMAIL_DIRECTIONS.join(', ')}`,
  })
  direction?: (typeof EMAIL_DIRECTIONS)[number];

  @IsOptional()
  @IsIn(SORT_ORDERS, {
    message: `sortOrder must be one of: ${SORT_ORDERS.join(', ')}`,
  })
  sortOrder: (typeof SORT_ORDERS)[number] = 'desc';
}
