import { Transform } from 'class-transformer';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { DATA_IMPORT_ENTITY_TYPES } from '@agentcrm/types';

function parseJsonField(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    // Left as the raw string on purpose — @IsObject then rejects it
    // with a clear "fieldMapping must be a JSON object" message instead
    // of this transform swallowing a malformed payload silently.
    return value;
  }
}

/**
 * The shared body shape for both `POST /import/preview` and `POST
 * /import/execute` — same request, same validation, either a dry-run
 * or a commit depending on which route it's posted to. Sent as
 * `multipart/form-data` alongside the uploaded file (see
 * ImportExportController), so every field here — including
 * `fieldMapping`, which is conceptually an object — arrives as a plain
 * string; `fieldMapping` is JSON-decoded by the `@Transform` above
 * before `@IsObject` ever sees it.
 */
export class ImportRequestDto {
  @IsIn(DATA_IMPORT_ENTITY_TYPES, {
    message: `entityType must be one of: ${DATA_IMPORT_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof DATA_IMPORT_ENTITY_TYPES)[number];

  @Transform(({ value }) => parseJsonField(value))
  @IsObject({ message: 'fieldMapping must be a JSON object.' })
  fieldMapping!: Record<string, string>;

  // Required only for entityType: 'DEAL' (a CSV row essentially never
  // carries a valid pipelineId/stageId of its own) — enforced in
  // ImportService, not here, since it depends on a sibling field's
  // VALUE rather than just its presence. See DealImportValidator.
  @IsOptional()
  @IsUUID('4', { message: 'defaultPipelineId must be a valid UUID.' })
  defaultPipelineId?: string;

  @IsOptional()
  @IsUUID('4', { message: 'defaultStageId must be a valid UUID.' })
  defaultStageId?: string;

  // Only meaningful on POST /import/execute — when present, the
  // mapping used for this import is also saved as a reusable
  // FieldMapping under this name. Ignored by /import/preview.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  mappingName?: string;
}
