import type { DataImportStatus, ImportExecuteResult } from '@agentcrm/types';

/** The `POST /import/execute` response — returned only after a real,
 * committed transaction; see ImportService.executeImport. */
export class ImportExecuteResponseDto implements ImportExecuteResult {
  dataImportId!: string;
  recordCount!: number;
  status!: DataImportStatus;
}
