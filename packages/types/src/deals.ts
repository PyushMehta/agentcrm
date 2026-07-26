/**
 * Deal shapes shared between apps/api (Deals module) and apps/web
 * (Kanban board, Deal forms/details) — see docs/PRODUCT_STRUCTURE.md §3.
 * Same conventions as contacts.ts/companies.ts: plain types, not the
 * source of validation truth; `DealStatus`/`DealPriority` mirror the
 * enums in prisma/schema.prisma.
 *
 * Note on `value`: it's `bigint` in Postgres/Prisma (same precision
 * rationale as Company.annualRevenue), so the wire representation is a
 * decimal string (`"50000"`), never a JS `number` — see companies.ts's
 * identical note. `CreateDealInput`/`UpdateDealInput` accept a plain
 * `number` since realistic deal values fit safely within a JS number's
 * precision.
 *
 * Note on `status`/`wonAt`/`lostAt`/`closedReason`: deliberately absent
 * from `CreateDealInput`/`UpdateDealInput` — they're never client-set
 * directly. They're derived server-side from the destination
 * PipelineStage's `isWon`/`isLost` flags whenever a Deal is created or
 * moved (`MoveDealInput`) — see apps/api's DealsService.
 */
import type { CompanySummary } from './companies';
import type { ContactSummary } from './contacts';
import type { SortOrder } from './common';

export const DEAL_STATUSES = ['OPEN', 'WON', 'LOST'] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];

export const DEAL_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type DealPriority = (typeof DEAL_PRIORITIES)[number];

/** The minimal shape embedded on an Activity — see activities.ts. Mirrors
 * companies.ts's CompanySummary / contacts.ts's ContactSummary. */
export interface DealSummary {
  id: string;
  name: string;
  status: DealStatus;
}

export interface Deal {
  id: string;
  pipelineId: string;
  stageId: string;
  companyId: string | null;
  company: CompanySummary | null;
  primaryContactId: string | null;
  primaryContact: ContactSummary | null;
  ownerId: string;
  owner: { id: string; name: string };
  name: string;
  description: string | null;
  value: string | null;
  currency: string | null;
  probability: number | null;
  expectedCloseDate: string | null;
  status: DealStatus;
  priority: DealPriority;
  wonAt: string | null;
  lostAt: string | null;
  closedReason: string | null;
  metadata: Record<string, unknown> | null;
  tags: string[];
  createdBy: { id: string; name: string };
  // Custom Fields (Sprint 17) — see custom-fields.ts.
  customFields: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDealInput {
  pipelineId: string;
  stageId: string;
  companyId?: string;
  primaryContactId?: string;
  /** Defaults to the creating user when omitted — see DealsService. */
  ownerId?: string;
  name: string;
  description?: string;
  value?: number;
  currency?: string;
  probability?: number;
  expectedCloseDate?: string;
  priority?: DealPriority;
  metadata?: Record<string, unknown>;
  tags?: string[];
  customFields?: Record<string, unknown>;
}

/** `pipelineId`/`stageId` excluded — a Deal's Pipeline is immutable
 * after creation, and Stage moves exclusively go through
 * `PATCH /deals/:id/move` (`MoveDealInput`) so status derivation always
 * happens on the one code path that changes board position. */
export type UpdateDealInput = Partial<
  Omit<CreateDealInput, 'pipelineId' | 'stageId'>
>;

export interface MoveDealInput {
  stageId: string;
  /** Only meaningful when `stageId` resolves to an `isLost` Stage —
   * ignored otherwise. */
  closedReason?: string;
}

export type DealSortField =
  'name' | 'value' | 'expectedCloseDate' | 'createdAt' | 'probability';

export interface DealsQueryParams {
  page?: number;
  limit?: number;
  /** Matches Deal name, linked Company name, linked primary Contact
   * name, and owner name. */
  search?: string;
  pipelineId?: string;
  stageId?: string;
  ownerId?: string;
  priority?: DealPriority;
  status?: DealStatus;
  /** Inclusive date-range bounds on `expectedCloseDate`. */
  expectedCloseFrom?: string;
  expectedCloseTo?: string;
  sortBy?: DealSortField;
  sortOrder?: SortOrder;
}

/** The lean shape a Kanban card actually renders — deliberately smaller
 * than `Deal` (no description/metadata/tags/timestamps) to keep board
 * payloads light across every stage's deals at once. */
export interface DealBoardCard {
  id: string;
  stageId: string;
  name: string;
  company: CompanySummary | null;
  owner: { id: string; name: string };
  value: string | null;
  currency: string | null;
  priority: DealPriority;
  expectedCloseDate: string | null;
  status: DealStatus;
}

export interface PipelineBoardStage {
  id: string;
  name: string;
  order: number;
  isWon: boolean;
  isLost: boolean;
  dealCount: number;
  /** Sum of `value` across the stage's Deals, as a decimal string (same
   * BigInt-safety reasoning as `Deal.value`). */
  totalValue: string;
  deals: DealBoardCard[];
}

export interface PipelineBoard {
  pipeline: { id: string; name: string; description: string | null };
  stages: PipelineBoardStage[];
}

/** Query params for `GET /pipelines/:id/board` — the same filters that
 * make sense on a board already scoped to one Pipeline (no `pipelineId`/
 * `stageId`/`status` — status is implied by which stage a card sits in). */
export interface BoardQueryParams {
  search?: string;
  ownerId?: string;
  priority?: DealPriority;
  expectedCloseFrom?: string;
  expectedCloseTo?: string;
}
