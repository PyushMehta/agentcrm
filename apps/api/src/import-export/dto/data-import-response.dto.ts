import type { DataImportRecord, ImportRowError } from '@agentcrm/types';
import type { DataImportWithRelations } from '../repositories/data-import.repository';

/** Shapes one `DataImport` audit row for the wire — the brief's
 * required GDPR/audit trail record, matching the `DataImportRecord`
 * interface shared with the frontend via @agentcrm/types. */
export class DataImportResponseDto implements DataImportRecord {
  id!: string;
  entityType!: DataImportRecord['entityType'];
  recordCount!: number;
  status!: DataImportRecord['status'];
  fieldMapping!: Record<string, string>;
  mappingName!: string | null;
  errorsSummary!: string | null;
  errorsDetail!: ImportRowError[] | null;
  createdAt!: string;
  updatedAt!: string;
  user!: { id: string; name: string };

  static fromEntity(record: DataImportWithRelations): DataImportResponseDto {
    const dto = new DataImportResponseDto();
    dto.id = record.id;
    dto.entityType = record.entityType;
    dto.recordCount = record.recordCount;
    dto.status = record.status;
    dto.fieldMapping = record.fieldMapping as Record<string, string>;
    dto.mappingName = record.mappingName;
    dto.errorsSummary = record.errorsSummary;
    dto.errorsDetail = record.errorsDetail as unknown as
      ImportRowError[] | null;
    dto.createdAt = record.createdAt.toISOString();
    dto.updatedAt = record.updatedAt.toISOString();
    dto.user = { id: record.user.id, name: record.user.name };
    return dto;
  }
}
