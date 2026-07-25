/**
 * Activity shapes shared between apps/api (Activities module) and apps/web
 * (Activities/timeline pages) — see docs/PRODUCT_STRUCTURE.md §3. Same
 * conventions as contacts.ts/companies.ts: plain types, not the source of
 * validation truth (that's apps/api's class-validator DTOs);
 * `ActivityType`/`ActivityStatus`/`ActivityVisibility` mirror the enums in
 * prisma/schema.prisma.
 *
 * Sprint 4 note: `ActivityAttachment` and `ActivityMention` are schema-only
 * foundations (see the Prisma schema comments) — `ActivityAttachment` has
 * no frontend or API surface at all yet (no upload capability exists), so
 * no type for it is exported here; `ActivityMention` does have a real,
 * usable slice (tagging existing Organization members on an Activity),
 * represented below as `mentionUserIds` (input) and `mentions` (output).
 *
 * Sprint 5 note: `dealId`/`deal` added — rather than a separate
 * "DealActivity" table, Deals reuse this same Activity model (see
 * prisma/schema.prisma's Activity.dealId comment for the full reasoning).
 */
import type { CompanySummary } from './companies';
import type { ContactSummary } from './contacts';
import type { DealSummary } from './deals';
import type { SortOrder } from './common';

export const ACTIVITY_TYPES = [
  'NOTE',
  'MEETING',
  'CALL',
  'EMAIL',
  'TASK',
  'SYSTEM_EVENT',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_STATUSES = [
  'DRAFT',
  'OPEN',
  'COMPLETED',
  'CANCELLED',
] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

export const ACTIVITY_VISIBILITIES = ['PUBLIC', 'PRIVATE'] as const;
export type ActivityVisibility = (typeof ACTIVITY_VISIBILITIES)[number];

export interface Activity {
  id: string;
  contactId: string | null;
  contact: ContactSummary | null;
  companyId: string | null;
  company: CompanySummary | null;
  dealId: string | null;
  deal: DealSummary | null;
  parentActivityId: string | null;
  title: string;
  content: string | null;
  type: ActivityType;
  status: ActivityStatus;
  visibility: ActivityVisibility;
  pinned: boolean;
  /** Arbitrary structured extension data — the AI-readiness extension
   * point (future embeddings references, summarization provenance, tool
   * results). Always `null` for any Activity created by code shipped in
   * this sprint; see the Prisma schema's Activity comment. */
  metadata: Record<string, unknown> | null;
  occurredAt: string;
  mentions: { id: string; name: string }[];
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

export interface CreateActivityInput {
  contactId?: string;
  companyId?: string;
  dealId?: string;
  parentActivityId?: string;
  title: string;
  content?: string;
  type: ActivityType;
  status?: ActivityStatus;
  visibility?: ActivityVisibility;
  pinned?: boolean;
  metadata?: Record<string, unknown>;
  /** ISO 8601 timestamp for when the event actually happened; defaults to
   * "now" server-side when omitted — see the Prisma schema's Activity
   * comment on why this is distinct from `createdAt`. */
  occurredAt?: string;
  mentionUserIds?: string[];
}

export type UpdateActivityInput = Partial<CreateActivityInput>;

export type ActivitySortField = 'occurredAt' | 'createdAt' | 'title';

export interface ActivitiesQueryParams {
  page?: number;
  limit?: number;
  /** Matches title, content, creator name, linked Contact name, and
   * linked Company name — see ActivitiesRepository.buildWhere. */
  search?: string;
  type?: ActivityType;
  status?: ActivityStatus;
  visibility?: ActivityVisibility;
  pinned?: boolean;
  contactId?: string;
  companyId?: string;
  dealId?: string;
  createdById?: string;
  /** Inclusive ISO 8601 date-range bounds on `occurredAt`. */
  occurredFrom?: string;
  occurredTo?: string;
  /** Fetch the reply thread of one Activity instead of the top-level
   * feed — see the Prisma schema's `parentActivityId` note. Top-level
   * results (the default) always have this unset. */
  parentActivityId?: string;
  sortBy?: ActivitySortField;
  sortOrder?: SortOrder;
}

/** Query params for GET /contacts/:id/timeline, GET
 * /companies/:id/timeline, and GET /deals/:id/timeline — the same filter
 * surface as ActivitiesQueryParams minus `search`/`contactId`/
 * `companyId`/`dealId`/`parentActivityId`/sort (the timeline is always
 * newest-first for one fixed Contact, Company, or Deal, per the
 * sprint's Timeline requirements). */
export interface TimelineQueryParams {
  page?: number;
  limit?: number;
  type?: ActivityType;
  createdById?: string;
  occurredFrom?: string;
  occurredTo?: string;
  pinned?: boolean;
}
