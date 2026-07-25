/**
 * Pipeline/PipelineStage shapes shared between apps/api (Pipelines
 * module) and apps/web (Pipeline Manager, Kanban board) — see
 * docs/PRODUCT_STRUCTURE.md §3. Same conventions as contacts.ts/
 * companies.ts: plain types, not the source of validation truth (that's
 * apps/api's class-validator DTOs).
 */
import type { SortOrder } from './common';

export interface PipelineStage {
  id: string;
  pipelineId: string;
  name: string;
  order: number;
  isWon: boolean;
  isLost: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Pipeline {
  id: string;
  name: string;
  description: string | null;
  /** Derived from the Prisma `archivedAt` timestamp — see
   * prisma/schema.prisma's Pipeline comment for why archiving is a
   * separate lifecycle from soft-delete. */
  archived: boolean;
  stages: PipelineStage[];
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
}

export interface CreatePipelineInput {
  name: string;
  description?: string;
}

export type UpdatePipelineInput = Partial<CreatePipelineInput> & {
  /** Setting `true`/`false` archives/unarchives the Pipeline — see
   * PipelinesService. */
  archived?: boolean;
};

export interface CreateStageInput {
  name: string;
  /** Zero-based position within the Pipeline; omitted appends to the
   * end. */
  order?: number;
  isWon?: boolean;
  isLost?: boolean;
}

export type UpdateStageInput = Partial<CreateStageInput>;

export type PipelineSortField = 'name' | 'createdAt';

export interface PipelinesQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  /** Archived Pipelines are excluded by default — see PipelinesService. */
  includeArchived?: boolean;
  sortBy?: PipelineSortField;
  sortOrder?: SortOrder;
}
