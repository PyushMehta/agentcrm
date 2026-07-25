import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ACTIVITY_STATUSES,
  ACTIVITY_TYPES,
  ACTIVITY_VISIBILITIES,
} from '@agentcrm/types';

export class CreateActivityDto {
  // Both nullable/independent, never mutually exclusive — an Activity can
  // attach to a Contact, a Company, both, or neither. Existence AND
  // organization ownership are verified in ActivitiesService before
  // either is ever written (mirrors ContactsService's companyId check
  // from Sprint 3) — these decorators only check UUID shape.
  @IsOptional()
  @IsUUID('4', { message: 'contactId must be a valid UUID.' })
  contactId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'companyId must be a valid UUID.' })
  companyId?: string;

  // Sprint 5: Deals reuse this Activity model instead of a separate
  // "DealActivity" table — see prisma/schema.prisma's Activity.dealId
  // comment. Same independent/optional posture as contactId/companyId.
  @IsOptional()
  @IsUUID('4', { message: 'dealId must be a valid UUID.' })
  dealId?: string;

  // Foundation for threaded replies — see prisma/schema.prisma's Activity
  // comment. Verified to exist and belong to the caller's Organization,
  // same posture as contactId/companyId.
  @IsOptional()
  @IsUUID('4', { message: 'parentActivityId must be a valid UUID.' })
  parentActivityId?: string;

  @IsString()
  @MinLength(1, { message: 'Title is required.' })
  @MaxLength(300)
  title!: string;

  // Markdown-rendered on the frontend (see ActivityCard) — stored as
  // plain text here, same as Contact/Company `notes`.
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  content?: string;

  @IsIn(ACTIVITY_TYPES, {
    message: `type must be one of: ${ACTIVITY_TYPES.join(', ')}`,
  })
  type!: (typeof ACTIVITY_TYPES)[number];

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
  @IsBoolean()
  pinned?: boolean;

  // The AI-readiness extension point — unused by any code in this sprint,
  // accepted here only so the column has a real, validated write path
  // once something needs it. See prisma/schema.prisma's Activity comment.
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  // Defaults to "now" server-side when omitted (ActivitiesService) — see
  // prisma/schema.prisma's occurredAt-vs-createdAt note.
  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  // @-mentions of existing Organization members — each ID is verified to
  // be a live member of the caller's Organization before being written
  // (ActivitiesService), never trusted at face value. No notification is
  // sent (Notifications is out of scope for this sprint) — this only
  // records who was tagged.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50, { message: 'An activity may mention at most 50 users.' })
  @IsUUID('4', {
    each: true,
    message: 'Each mentioned user ID must be a valid UUID.',
  })
  mentionUserIds?: string[];
}
