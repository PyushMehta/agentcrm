import {
  IsIn,
  IsObject,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { DATA_IMPORT_ENTITY_TYPES } from '@agentcrm/types';

/** `POST /import/mappings` body — a real JSON request (unlike
 * `ImportRequestDto`, which rides alongside a file upload), so
 * `mapping` arrives as a real object already, no string-transform
 * needed. */
export class CreateFieldMappingDto {
  @IsString()
  @MinLength(1, { message: 'Mapping name is required.' })
  @MaxLength(100)
  name!: string;

  @IsIn(DATA_IMPORT_ENTITY_TYPES, {
    message: `entityType must be one of: ${DATA_IMPORT_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof DATA_IMPORT_ENTITY_TYPES)[number];

  @IsObject({ message: 'mapping must be an object.' })
  mapping!: Record<string, string>;
}
