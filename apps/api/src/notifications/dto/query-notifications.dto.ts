import { Type } from 'class-transformer';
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
import { NOTIFICATION_PRIORITIES, NOTIFICATION_TYPES } from '@agentcrm/types';

export class QueryNotificationsDto {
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

  // Matches against title and body — see NotificationsRepository.buildWhere.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(NOTIFICATION_TYPES, {
    message: `type must be one of: ${NOTIFICATION_TYPES.join(', ')}`,
  })
  type?: (typeof NOTIFICATION_TYPES)[number];

  @IsOptional()
  @IsIn(NOTIFICATION_PRIORITIES, {
    message: `priority must be one of: ${NOTIFICATION_PRIORITIES.join(', ')}`,
  })
  priority?: (typeof NOTIFICATION_PRIORITIES)[number];

  // Not accepted on GET /notifications/unread — that route forces this
  // to `false` server-side regardless of what a client sends. See
  // NotificationsController.
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isRead?: boolean;
}
