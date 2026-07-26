import { PartialType, PickType } from '@nestjs/mapped-types';
import { CreateCustomFieldDto } from './create-custom-field.dto';

// `entityType`/`name`/`type` excluded — all three are immutable after
// creation, same rationale as packages/types/src/custom-fields.ts's
// UpdateCustomFieldInput (kept structurally in sync with this DTO by
// convention, same as every other Update*Dto in this codebase).
export class UpdateCustomFieldDto extends PartialType(
  PickType(CreateCustomFieldDto, [
    'label',
    'description',
    'required',
    'minLength',
    'maxLength',
    'minValue',
    'maxValue',
    'options',
    'defaultValue',
    'helpText',
    'displayOrder',
  ] as const),
) {}
