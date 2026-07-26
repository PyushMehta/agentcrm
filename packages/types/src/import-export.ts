/**
 * Import/Export shapes shared between apps/api (Import/Export module)
 * and apps/web (Import/Export admin page) — see
 * docs/PRODUCT_STRUCTURE.md §3. `DataImportEntityType`/`DataImportStatus`
 * mirror the enums declared in prisma/schema.prisma.
 */

export const DATA_IMPORT_ENTITY_TYPES = ['CONTACT', 'COMPANY', 'DEAL'] as const;
export type DataImportEntityType = (typeof DATA_IMPORT_ENTITY_TYPES)[number];

export const DATA_IMPORT_STATUSES = ['PENDING', 'SUCCESS', 'FAILED'] as const;
export type DataImportStatus = (typeof DATA_IMPORT_STATUSES)[number];

export const EXPORT_ENTITY_TYPES = [
  'CONTACT',
  'COMPANY',
  'DEAL',
  'ALL',
] as const;
export type ExportEntityType = (typeof EXPORT_ENTITY_TYPES)[number];

export const EXPORT_FORMATS = ['csv', 'json'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** A CSV column name (or JSON source key) → CRM field name. */
export type FieldMappingDict = Record<string, string>;

export interface ImportRowError {
  rowNumber: number;
  field: string;
  reason: string;
}

/**
 * A row's shape after `fieldMapping` + type normalization but BEFORE
 * any record exists — a dry-run creates nothing, so this is
 * deliberately not entity-shaped (no `id`, no `createdAt`): it is
 * exactly the plain object that would be handed to
 * CreateContactDto/CreateCompanyDto/CreateDealDto on execute.
 */
export type ImportPreviewRow = Record<string, unknown>;

export interface ImportPreviewResult {
  valid: number;
  invalid: number;
  preview: ImportPreviewRow[];
  errors: ImportRowError[];
}

export interface ImportExecuteResult {
  dataImportId: string;
  recordCount: number;
  status: DataImportStatus;
}

export interface DataImportRecord {
  id: string;
  entityType: DataImportEntityType;
  recordCount: number;
  status: DataImportStatus;
  fieldMapping: FieldMappingDict;
  mappingName: string | null;
  errorsSummary: string | null;
  errorsDetail: ImportRowError[] | null;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string };
}

export interface ImportHistoryQueryParams {
  page?: number;
  limit?: number;
  status?: DataImportStatus;
  entityType?: DataImportEntityType;
}

export interface FieldMappingRecord {
  id: string;
  name: string;
  entityType: DataImportEntityType;
  mapping: FieldMappingDict;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFieldMappingInput {
  name: string;
  entityType: DataImportEntityType;
  mapping: FieldMappingDict;
}

export interface ExportFilters {
  search?: string;
  status?: string;
  createdFrom?: string;
  createdTo?: string;
}

export interface ExportRequestInput {
  entityType: ExportEntityType;
  format: ExportFormat;
  filters?: ExportFilters;
}
