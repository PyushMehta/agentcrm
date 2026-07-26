import type {
  ImportPreviewResult,
  ImportPreviewRow,
  ImportRowError,
} from '@agentcrm/types';

/** The `POST /import/preview` response — a dry-run: nothing was
 * created, `preview` is the first 10 rows' post-mapping,
 * post-normalization plain data (not real entities — see
 * `ImportPreviewRow`'s doc comment in packages/types). */
export class ImportPreviewResponseDto implements ImportPreviewResult {
  valid!: number;
  invalid!: number;
  preview!: ImportPreviewRow[];
  errors!: ImportRowError[];

  static build(result: ImportPreviewResult): ImportPreviewResponseDto {
    const dto = new ImportPreviewResponseDto();
    dto.valid = result.valid;
    dto.invalid = result.invalid;
    dto.preview = result.preview;
    dto.errors = result.errors;
    return dto;
  }
}
