/**
 * Contact shapes shared between apps/api (Contacts module) and apps/web
 * (Contacts pages) — see docs/PRODUCT_STRUCTURE.md §3.
 *
 * These are plain types, not the source of validation truth: apps/api's
 * class-validator DTOs (apps/api/src/contacts/dto/) enforce the actual
 * rules at the API boundary and are kept structurally compatible with the
 * types below by convention. `ContactStatus`/`ContactSource` mirror the
 * enums declared in prisma/schema.prisma — if one changes, update the
 * other; Prisma's enum can't be imported here without pulling
 * @prisma/client (a backend-only dependency) into the frontend.
 *
 * Sprint 3 note: `companyName` (a free-text string) has been replaced by
 * `companyId` + an embedded `company` summary — see companies.ts.
 */
import type { CompanySummary } from './companies';
import type { SortOrder } from './common';

export const CONTACT_STATUSES = [
  'LEAD',
  'ACTIVE',
  'INACTIVE',
  'ARCHIVED',
] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const CONTACT_SOURCES = [
  'WEBSITE',
  'REFERRAL',
  'COLD_OUTREACH',
  'SOCIAL_MEDIA',
  'EVENT',
  'OTHER',
] as const;
export type ContactSource = (typeof CONTACT_SOURCES)[number];

/** The minimal shape embedded on an Activity — see activities.ts. Mirrors
 * companies.ts's CompanySummary. */
export interface ContactSummary {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
}

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  companyId: string | null;
  company: CompanySummary | null;
  jobTitle: string | null;
  status: ContactStatus;
  source: ContactSource | null;
  notes: string | null;
  website: string | null;
  linkedin: string | null;
  timezone: string | null;
  tags: string[];
  createdBy: { id: string; name: string };
  // Lead Management (Sprint 15) — real columns on every Contact, not
  // just ones currently `status: LEAD` (a converted lead keeps its
  // historical score/conversion timestamp) — see leads.ts's `Lead`
  // interface for the narrower, lead-focused view of the same data.
  leadScore: number | null;
  convertedAt: string | null;
  // Custom Fields (Sprint 17) — see custom-fields.ts. `null` for any
  // Contact created before its Organization defined its first Contact
  // custom field.
  customFields: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateContactInput {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  companyId?: string;
  jobTitle?: string;
  status?: ContactStatus;
  source?: ContactSource;
  notes?: string;
  website?: string;
  linkedin?: string;
  timezone?: string;
  tags?: string[];
  customFields?: Record<string, unknown>;
}

export type UpdateContactInput = Partial<CreateContactInput>;

export type ContactSortField =
  'createdAt' | 'updatedAt' | 'firstName' | 'lastName';

export interface ContactsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: ContactStatus;
  source?: ContactSource;
  tags?: string[];
  companyId?: string;
  sortBy?: ContactSortField;
  sortOrder?: SortOrder;
}
