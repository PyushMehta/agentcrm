import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { DEAL_PRIORITIES } from '@agentcrm/types';

export class CreateDealDto {
  @IsUUID('4', { message: 'pipelineId must be a valid UUID.' })
  pipelineId!: string;

  @IsUUID('4', { message: 'stageId must be a valid UUID.' })
  stageId!: string;

  // Existence AND organization ownership of every ID below are verified
  // in DealsService before any is ever written — these decorators only
  // check shape, same posture as every prior sprint's foreign-key DTOs.
  @IsOptional()
  @IsUUID('4', { message: 'companyId must be a valid UUID.' })
  companyId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'primaryContactId must be a valid UUID.' })
  primaryContactId?: string;

  // Defaults to the creating user when omitted — see DealsService.
  @IsOptional()
  @IsUUID('4', { message: 'ownerId must be a valid UUID.' })
  ownerId?: string;

  @IsString()
  @MinLength(1, { message: 'Name is required.' })
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  value?: number;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  probability?: number;

  @IsOptional()
  @IsISO8601()
  expectedCloseDate?: string;

  @IsOptional()
  @IsIn(DEAL_PRIORITIES, {
    message: `priority must be one of: ${DEAL_PRIORITIES.join(', ')}`,
  })
  priority?: (typeof DEAL_PRIORITIES)[number];

  // AI-readiness extension point — see prisma/schema.prisma's Deal
  // comment. Unused by any code in this sprint.
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  // Tags are managed inline through the Deal endpoints, same
  // get-or-created-per-Organization pattern as Contact/Company tags.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'A deal may have at most 20 tags.' })
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  tags?: string[];

  // Sprint 17 — see CreateContactDto's identical comment.
  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown>;
}
