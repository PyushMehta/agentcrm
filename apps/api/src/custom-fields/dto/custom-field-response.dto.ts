import type { CustomField as CustomFieldShape } from '@agentcrm/types';
import type { CustomField } from '@prisma/client';

/**
 * Shapes a CustomField definition for the wire, matching the
 * `CustomField` interface shared with the frontend via @agentcrm/types
 * — same pattern as every prior sprint's ResponseDto. Constraints are
 * nested under one `constraints` object on the wire rather than left as
 * flat `minLength`/`maxLength`/etc. properties — mirrors how the brief
 * itself describes `CustomFieldResponseDto`.
 */
export class CustomFieldResponseDto implements CustomFieldShape {
  id!: string;
  entityType!: CustomFieldShape['entityType'];
  name!: string;
  label!: string;
  description!: string | null;
  type!: CustomFieldShape['type'];
  required!: boolean;
  constraints!: CustomFieldShape['constraints'];
  displayOrder!: number;
  helpText!: string | null;
  createdAt!: string;
  updatedAt!: string;

  static fromEntity(field: CustomField): CustomFieldResponseDto {
    const dto = new CustomFieldResponseDto();
    dto.id = field.id;
    dto.entityType = field.entityType;
    dto.name = field.name;
    dto.label = field.label;
    dto.description = field.description;
    dto.type = field.type;
    dto.required = field.required;
    dto.constraints = {
      minLength: field.minLength ?? undefined,
      maxLength: field.maxLength ?? undefined,
      minValue: field.minValue ?? undefined,
      maxValue: field.maxValue ?? undefined,
      options: (field.options as string[] | null) ?? undefined,
      defaultValue: field.defaultValue ?? undefined,
    };
    dto.displayOrder = field.displayOrder;
    dto.helpText = field.helpText;
    dto.createdAt = field.createdAt.toISOString();
    dto.updatedAt = field.updatedAt.toISOString();
    return dto;
  }
}
