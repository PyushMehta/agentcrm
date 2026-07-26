import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { CUSTOM_FIELD_ENTITY_TYPES, CUSTOM_FIELD_TYPES } from '@agentcrm/types';

// "industryFocus", not "Industry Focus" — this becomes the literal JSON
// key written into Contact/Company/Deal.customFields, so it follows
// identifier rules, not display rules (see `label` for the human text).
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/;

export class CreateCustomFieldDto {
  @IsIn(CUSTOM_FIELD_ENTITY_TYPES, {
    message: `entityType must be one of: ${CUSTOM_FIELD_ENTITY_TYPES.join(', ')}`,
  })
  entityType!: (typeof CUSTOM_FIELD_ENTITY_TYPES)[number];

  // Immutable once created — see CustomField's schema comment.
  @IsString()
  @Matches(NAME_PATTERN, {
    message:
      'name must start with a letter and contain only letters, numbers, and underscores.',
  })
  @MaxLength(64)
  name!: string;

  @IsString()
  @MinLength(1, { message: 'Label is required.' })
  @MaxLength(150)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsIn(CUSTOM_FIELD_TYPES, {
    message: `type must be one of: ${CUSTOM_FIELD_TYPES.join(', ')}`,
  })
  type!: (typeof CUSTOM_FIELD_TYPES)[number];

  @IsOptional()
  @IsBoolean()
  required?: boolean = false;

  // Constraints — only meaningful for the type they're named after (see
  // apps/api/src/custom-fields/utils/build-zod-schema.util.ts); left
  // unenforced-by-type here the same way CreateDealDto's fields don't
  // cross-validate against each other — the Service layer applies each
  // constraint only when it's relevant.
  @IsOptional()
  @IsInt()
  @Min(0)
  minLength?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  maxLength?: number;

  @IsOptional()
  @IsInt()
  minValue?: number;

  @IsOptional()
  @IsInt()
  maxValue?: number;

  // Required (and meaningful) only for type: SELECT — enforced in
  // CustomFieldsService, not here, since a shape-only decorator can't
  // express "required if type === SELECT" cleanly. See ValidateIf usage
  // below for the analogous "shape" that class-validator CAN express.
  @IsOptional()
  @ValidateIf((dto: CreateCustomFieldDto) => dto.options !== undefined)
  @IsArray()
  @ArrayMinSize(1, { message: 'A SELECT field needs at least one option.' })
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  options?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  defaultValue?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  helpText?: string;

  @IsOptional()
  @IsInt()
  displayOrder?: number = 0;
}
