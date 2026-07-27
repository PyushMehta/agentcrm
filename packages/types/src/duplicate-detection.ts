/**
 * Duplicate Detection & Merge shapes shared between apps/api (Duplicate
 * Detection module) and apps/web (the scanner/merge-preview UI) — see
 * docs/PRODUCT_STRUCTURE.md §3. `MergeEntityType`/`MergeStatus` mirror
 * the enums declared in prisma/schema.prisma.
 */
import type { Company } from './companies';
import type { Contact } from './contacts';
import type { Deal } from './deals';

export const MERGE_ENTITY_TYPES = ['CONTACT', 'COMPANY', 'DEAL'] as const;
export type MergeEntityType = (typeof MERGE_ENTITY_TYPES)[number];

export const MERGE_STATUSES = ['SUCCESS', 'FAILED'] as const;
export type MergeStatus = (typeof MERGE_STATUSES)[number];

export const DETECTION_METHODS = ['ai', 'rules', 'both'] as const;
export type DetectionMethod = (typeof DETECTION_METHODS)[number];

/** A generic union type — any entity's wire shape the scanner might
 * return a pair of, since CONTACT/COMPANY/DEAL have different fields. */
export type MergeableRecord = Contact | Company | Deal;

export interface DuplicateMatch {
  id1: string;
  id2: string;
  record1: MergeableRecord;
  record2: MergeableRecord;
  /** 0-100, absent when the AI provider was unavailable/unconfigured —
   * never a fabricated number standing in for a real failure. */
  aiScore: number | null;
  /** 0-100, absent when `method: 'ai'` was requested (no rule-based pass ran). */
  rulesScore: number | null;
  /** `max(aiScore, rulesScore)` — the one number driving the
   * `scoreThreshold` filter and result ordering. */
  combinedScore: number;
  reasoning: string;
  matchedFields: string[];
}

export interface DetectDuplicatesQueryParams {
  entityType: MergeEntityType;
  scoreThreshold?: number;
  method?: DetectionMethod;
  /** Scope a scan to pairs involving one specific record — powers the
   * "Check for duplicates" button on a Contact/Company/Deal detail page. */
  recordId?: string;
  page?: number;
  limit?: number;
}

export interface ScorePairInput {
  entityType: MergeEntityType;
  id1: string;
  id2: string;
}

export interface ScorePairResult {
  aiScore: number | null;
  rulesScore: number | null;
  combinedScore: number;
  reasoning: string;
  matchedFields: string[];
}

export interface DuplicateDetectionRules {
  /** Below this `combinedScore`, a pair is never returned by a scan. */
  scoreThreshold: number;
  enableAi: boolean;
  enableRuleBased: boolean;
}

export interface UpdateDuplicateDetectionRulesInput {
  entityType: MergeEntityType;
  scoreThreshold?: number;
  enableAi?: boolean;
  enableRuleBased?: boolean;
}

/** `'source' | 'target'` per field name (unlisted fields default to
 * `'target'`); `customFields`/`tags` have their own three-way strategy
 * — see `MergeService`'s doc comment for why this is one generic,
 * string-keyed shape rather than a bespoke interface per entity type. */
export interface MergeStrategy {
  fields?: Record<string, 'source' | 'target'>;
  customFields?: 'source' | 'target' | 'merge';
  tags?: 'union' | 'source' | 'target';
}

export interface MergeFieldDiff {
  source: unknown;
  target: unknown;
  winner: 'source' | 'target';
}

export interface MergePreviewResult {
  sourceId: string;
  targetId: string;
  sourceRecord: MergeableRecord;
  targetRecord: MergeableRecord;
  mergedRecord: MergeableRecord;
  fieldsAffected: Record<string, MergeFieldDiff>;
  relatedRecordsImpact: {
    activitiesAffected: number;
    dealsAffected: number;
    emailMessagesAffected: number;
    notificationsAffected: number;
  };
}

export interface MergeRequestInput {
  entityType: MergeEntityType;
  sourceId: string;
  targetId: string;
  mergeStrategy?: MergeStrategy;
}

export interface MergeExecuteResult {
  mergeHistoryId: string;
  sourceId: string;
  targetId: string;
  status: MergeStatus;
}

export interface MergeHistoryRecord {
  id: string;
  entityType: MergeEntityType;
  sourceId: string;
  targetId: string;
  mergedBy: { id: string; name: string };
  fieldsKept: Record<string, MergeFieldDiff>;
  fieldsDiscarded: Record<string, unknown> | null;
  status: MergeStatus;
  error: string | null;
  createdAt: string;
}

export interface MergeHistoryQueryParams {
  entityType?: MergeEntityType;
  page?: number;
  limit?: number;
}
