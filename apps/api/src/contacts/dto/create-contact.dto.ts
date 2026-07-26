import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CONTACT_SOURCES, CONTACT_STATUSES } from '@agentcrm/types';

export class CreateContactDto {
  @IsString()
  @MinLength(1, { message: 'First name is required.' })
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MinLength(1, { message: 'Last name is required.' })
  @MaxLength(100)
  lastName!: string;

  @IsOptional()
  @IsEmail({}, { message: 'Email must be a valid email address.' })
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  // Sprint 3: a real foreign key, not a free-text company name — see
  // prisma/schema.prisma's Contact comment. Existence AND organization
  // ownership are both verified in ContactsService before this is ever
  // written (see CompaniesService.assertBelongsToOrganization) — this
  // decorator only checks that it's shaped like a UUID.
  @IsOptional()
  @IsUUID('4', { message: 'companyId must be a valid UUID.' })
  companyId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  jobTitle?: string;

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

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;

  @IsOptional()
  @IsUrl({}, { message: 'Website must be a valid URL.' })
  @MaxLength(255)
  website?: string;

  @IsOptional()
  @IsUrl({}, { message: 'LinkedIn must be a valid URL.' })
  @MaxLength(255)
  linkedin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  timezone?: string;

  // Tags are managed inline through the Contact endpoints — see
  // ContactsService.create/update. No separate /tags CRUD surface exists
  // (not part of this module's API Endpoints list); tag names are
  // get-or-created on the fly, scoped to the caller's Organization.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'A contact may have at most 20 tags.' })
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  tags?: string[];

  // Sprint 17: shape-only here (an object of unknown keys) — the real
  // per-key validation (does this key have a definition, is the value
  // the right type) happens in ContactsService via CustomFieldValidator,
  // against this Organization's live CustomField definitions, which a
  // static decorator can't express. See prisma/schema.prisma's Contact
  // comment and README.md "Custom Fields."
  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown>;
}
