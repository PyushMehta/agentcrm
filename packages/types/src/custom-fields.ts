/**
 * Custom Fields shapes shared between apps/api (Custom Fields module) and
 * apps/web (the /admin/settings/custom-fields page and the dynamic field
 * inputs rendered on Contact/Company/Deal forms/details) — see
 * docs/PRODUCT_STRUCTURE.md §3. `CustomFieldEntityType`/`CustomFieldType`
 * mirror the enums declared in prisma/schema.prisma.
 *
 * A `CustomField` here is a field DEFINITION — the admin-managed metadata
 * describing a field's type/constraints. The field's actual VALUE lives
 * in the `customFields: Record<string, unknown> | null` property on
 * `Contact`/`Company`/`Deal` themselves (see contacts.ts/companies.ts/
 * deals.ts), keyed by `CustomField.name`.
 */

export const CUSTOM_FIELD_ENTITY_TYPES = [
  'CONTACT',
  'COMPANY',
  'DEAL',
] as const;
export type CustomFieldEntityType = (typeof CUSTOM_FIELD_ENTITY_TYPES)[number];

export const CUSTOM_FIELD_TYPES = [
  'TEXT',
  'NUMBER',
  'DATE',
  'SELECT',
  'CHECKBOX',
  'EMAIL',
  'URL',
  'PHONE',
] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export interface CustomFieldConstraints {
  minLength?: number;
  maxLength?: number;
  minValue?: number;
  maxValue?: number;
  /** Only meaningful for `type: 'SELECT'`. */
  options?: string[];
  defaultValue?: string;
}

export interface CustomField {
  id: string;
  entityType: CustomFieldEntityType;
  name: string;
  label: string;
  description: string | null;
  type: CustomFieldType;
  required: boolean;
  constraints: CustomFieldConstraints;
  displayOrder: number;
  helpText: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCustomFieldInput {
  entityType: CustomFieldEntityType;
  name: string;
  label: string;
  description?: string;
  type: CustomFieldType;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  minValue?: number;
  maxValue?: number;
  options?: string[];
  defaultValue?: string;
  helpText?: string;
  displayOrder?: number;
}

/** `entityType`/`name`/`type` excluded — all three are immutable after
 * creation. `name` and `entityType` together form the JSON key already
 * written into every entity's `customFields` column; `type` is excluded
 * for the same reason — changing it out from under already-stored
 * values would make them silently misleading rather than orphaned-and-
 * harmless. See CustomField's schema comment and README.md "Custom
 * Fields §Why name is immutable but label is mutable." */
export type UpdateCustomFieldInput = Partial<
  Omit<CreateCustomFieldInput, 'entityType' | 'name' | 'type'>
>;

export interface CustomFieldsQueryParams {
  page?: number;
  limit?: number;
  entityType?: CustomFieldEntityType;
}

/** `GET /admin/custom-fields-catalog` — static reference data the
 * frontend uses to render the "create a custom field" form (which entity
 * types and field types exist, and which constraint inputs apply to
 * each type) without hard-coding the enum lists twice. */
export interface CustomFieldsCatalog {
  entityTypes: CustomFieldEntityType[];
  fieldTypes: CustomFieldType[];
}
