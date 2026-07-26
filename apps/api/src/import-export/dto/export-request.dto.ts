import { Type } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { EXPORT_ENTITY_TYPES, EXPORT_FORMATS } from '@agentcrm/types';

export class ExportFiltersDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  status?: string;

  @IsOptional()
  @IsISO8601()
  createdFrom?: string;

  @IsOptional()
  @IsISO8601()
  createdTo?: string;
}

/**
 * `POST /export` body. A POST (not the brief's literal "Query:"
 * wording) so `filters` can be a real nested JSON object instead of
 * being flattened into query-string params — every other multi-field,
 * non-file request in this codebase (workflow test payloads, agent
 * decide/confirm) already takes its input as a JSON body, and Export
 * has no file to upload that would force `multipart/form-data` the way
 * Import does.
 */
export class ExportRequestDto {
  @IsIn(EXPORT_ENTITY_TYPES, {
    message: `entityType must be one of: ${EXPORT_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof EXPORT_ENTITY_TYPES)[number];

  @IsIn(EXPORT_FORMATS, {
    message: `format must be one of: ${EXPORT_FORMATS.join(', ')}`,
  })
  format!: (typeof EXPORT_FORMATS)[number];

  @IsOptional()
  @ValidateNested()
  @Type(() => ExportFiltersDto)
  filters?: ExportFiltersDto;
}
