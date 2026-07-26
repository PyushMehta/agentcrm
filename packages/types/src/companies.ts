/**
 * Company shapes shared between apps/api (Companies module) and apps/web
 * (Companies pages) — see docs/PRODUCT_STRUCTURE.md §3. Same conventions
 * as contacts.ts: plain types, not the source of validation truth (that's
 * apps/api's class-validator DTOs); `CompanyIndustry` mirrors the enum in
 * prisma/schema.prisma.
 *
 * Note on `annualRevenue`: it's `bigint` in Postgres/Prisma (a large
 * company's revenue can exceed a 32-bit int), but JSON has no BigInt type
 * — the wire representation is a decimal string (`"2500000000"`), never a
 * JS `number`, to avoid precision loss. `CreateCompanyInput` accepts a
 * plain `number` since realistic revenue figures (whole currency units)
 * fit safely within a JS number's precision.
 */
import type { SortOrder } from './common';

export const COMPANY_INDUSTRIES = [
  'TECHNOLOGY',
  'FINANCE',
  'HEALTHCARE',
  'RETAIL',
  'MANUFACTURING',
  'EDUCATION',
  'REAL_ESTATE',
  'HOSPITALITY',
  'MEDIA',
  'CONSULTING',
  'GOVERNMENT',
  'NONPROFIT',
  'OTHER',
] as const;
export type CompanyIndustry = (typeof COMPANY_INDUSTRIES)[number];

export interface Company {
  id: string;
  name: string;
  legalName: string | null;
  website: string | null;
  domain: string | null;
  email: string | null;
  phone: string | null;
  industry: CompanyIndustry | null;
  employeeCount: number | null;
  annualRevenue: string | null;
  description: string | null;
  linkedin: string | null;
  twitter: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  timezone: string | null;
  notes: string | null;
  tags: string[];
  contactCount: number;
  createdBy: { id: string; name: string };
  // Custom Fields (Sprint 17) — see custom-fields.ts.
  customFields: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

/** The minimal shape embedded on a Contact — see contacts.ts. */
export interface CompanySummary {
  id: string;
  name: string;
  domain: string | null;
  industry: CompanyIndustry | null;
}

export interface CreateCompanyInput {
  name: string;
  legalName?: string;
  website?: string;
  domain?: string;
  email?: string;
  phone?: string;
  industry?: CompanyIndustry;
  employeeCount?: number;
  annualRevenue?: number;
  description?: string;
  linkedin?: string;
  twitter?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  timezone?: string;
  notes?: string;
  tags?: string[];
  customFields?: Record<string, unknown>;
}

export type UpdateCompanyInput = Partial<CreateCompanyInput>;

export type CompanySortField =
  'createdAt' | 'updatedAt' | 'name' | 'employeeCount';

export interface CompaniesQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  industry?: CompanyIndustry;
  country?: string;
  employeeCountMin?: number;
  employeeCountMax?: number;
  sortBy?: CompanySortField;
  sortOrder?: SortOrder;
}
