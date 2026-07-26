/**
 * Lead shapes shared between apps/api (Leads module) and apps/web
 * (Leads pages) — see docs/PRODUCT_STRUCTURE.md §3.
 *
 * Sprint 15 note: there is no separate Lead entity. A "lead" is a
 * `Contact` with `status: 'LEAD'` — see contacts.ts. `Lead` below is
 * the same wire shape as `Contact` plus `leadScore`/`convertedAt`,
 * intentionally narrower than the full `Contact` type (no `notes`,
 * `website`, `linkedin`, `timezone`, `createdBy`) since the Leads
 * surface never needs those fields — see README.md "Lead Management
 * §Architectural decisions."
 */
import type { CompanySummary } from './companies';
import type { ContactSource, ContactStatus } from './contacts';
import type { SortOrder } from './common';

export interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  status: ContactStatus;
  source: ContactSource | null;
  leadScore: number | null;
  convertedAt: string | null;
  companyId: string | null;
  company: CompanySummary | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export type LeadSortField = 'leadScore' | 'createdAt' | 'name';

export interface LeadsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: ContactStatus;
  source?: ContactSource;
  scoreMin?: number;
  scoreMax?: number;
  sortBy?: LeadSortField;
  sortOrder?: SortOrder;
}

export interface UpdateLeadScoreInput {
  score: number;
}

export interface ConvertLeadInput {
  dealId?: string;
}

export interface ConvertLeadResult {
  contact: Lead;
  notification: string;
}
