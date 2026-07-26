import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { COMPANY_INDUSTRIES } from '@agentcrm/types';

const DOMAIN_PATTERN =
  /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

export class CreateCompanyDto {
  @IsString()
  @MinLength(1, { message: 'Company name is required.' })
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  legalName?: string;

  @IsOptional()
  @IsUrl({}, { message: 'Website must be a valid URL.' })
  @MaxLength(255)
  website?: string;

  @IsOptional()
  @IsString()
  @Matches(DOMAIN_PATTERN, { message: 'Domain must look like "example.com".' })
  @MaxLength(255)
  domain?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Email must be a valid email address.' })
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @IsOptional()
  @IsIn(COMPANY_INDUSTRIES, {
    message: `industry must be one of: ${COMPANY_INDUSTRIES.join(', ')}`,
  })
  industry?: (typeof COMPANY_INDUSTRIES)[number];

  @IsOptional()
  @IsInt()
  @Min(0, { message: 'employeeCount cannot be negative.' })
  @Max(100_000_000)
  employeeCount?: number;

  @IsOptional()
  @IsInt()
  @Min(0, { message: 'annualRevenue cannot be negative.' })
  annualRevenue?: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsUrl({}, { message: 'LinkedIn must be a valid URL.' })
  @MaxLength(255)
  linkedin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  twitter?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine2?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  // Convention: ISO 3166-1 alpha-2 (e.g. "US") — not enforced strictly here
  // to avoid rejecting free-text entries a starter kit's first users are
  // likely to type; see prisma/schema.prisma's Company comment.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  timezone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;

  // Managed inline, same pattern as Sprint 2's Contact tags — see
  // CompaniesService and prisma/schema.prisma's CompanyTag comment.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'A company may have at most 20 tags.' })
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  tags?: string[];

  // Sprint 17 — see CreateContactDto's identical comment.
  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown>;
}
