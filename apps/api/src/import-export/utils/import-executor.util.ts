import type { DataImportEntityType, FieldMappingDict } from '@agentcrm/types';

/**
 * Applies a `FieldMapping` (`{"First Name": "firstName", ...}`) to one
 * parsed source row, producing a plain object keyed by CRM field names
 * — the brief's "transform `{ "First Name": "John" }` → `{ firstName:
 * "John" }`." A mapping entry with no target (empty string, meaning
 * "don't import this column") is skipped; a source column absent from
 * this particular row (a short CSV row, or a JSON object missing a key)
 * is skipped rather than written as `undefined`.
 */
export function mapFields(
  row: Record<string, unknown>,
  mapping: FieldMappingDict,
): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [sourceColumn, targetField] of Object.entries(mapping)) {
    if (!targetField) continue;
    if (Object.prototype.hasOwnProperty.call(row, sourceColumn)) {
      mapped[targetField] = row[sourceColumn];
    }
  }
  return mapped;
}

// Every value here comes from a CSV cell (always a string) or a JSON
// field (could already be a real number/array) — normalization has to
// handle both. Field lists are deliberately per-entityType: `value` is
// numeric on a Deal but doesn't exist on a Contact, and coercing a
// Contact's unrelated `value`-named custom column would be a bug, not
// a feature.
const NUMERIC_FIELDS: Record<DataImportEntityType, readonly string[]> = {
  CONTACT: [],
  COMPANY: ['employeeCount', 'annualRevenue'],
  DEAL: ['value', 'probability'],
};

const ENUM_FIELDS: Record<DataImportEntityType, readonly string[]> = {
  CONTACT: ['status', 'source'],
  COMPANY: ['industry'],
  DEAL: ['priority'],
};

const ARRAY_FIELDS = ['tags'];

/**
 * Type-coerces a mapped row's values into what
 * CreateContactDto/CreateCompanyDto/CreateDealDto actually expect —
 * the brief's "normalizeData... type coercion (dates, enums, numbers)."
 * Deliberately does NOT touch date fields: `expectedCloseDate`'s own
 * `@IsISO8601` validator is the single source of truth for "is this a
 * valid date," so a bad date is surfaced as a real validation error
 * with a real reason, not silently reinterpreted here.
 *
 * An empty cell (`""` after trimming) is omitted entirely, not kept as
 * an empty string — the difference between "not provided" (fine for an
 * `@IsOptional` field) and "provided but blank" (would fail `@MinLength`
 * on a required field, or make an optional field validate a pointless
 * empty string) matters for validation correctness.
 */
export function normalizeRow(
  mappedRow: Record<string, unknown>,
  entityType: DataImportEntityType,
): Record<string, unknown> {
  const numericFields = NUMERIC_FIELDS[entityType];
  const enumFields = ENUM_FIELDS[entityType];
  const normalized: Record<string, unknown> = {};

  for (const [field, rawValue] of Object.entries(mappedRow)) {
    if (rawValue === undefined || rawValue === null) continue;
    const value = typeof rawValue === 'string' ? rawValue.trim() : rawValue;
    if (value === '') continue;

    if (ARRAY_FIELDS.includes(field)) {
      normalized[field] =
        typeof value === 'string'
          ? value
              .split(',')
              .map((item) => item.trim())
              .filter((item) => item.length > 0)
          : value;
    } else if (numericFields.includes(field)) {
      const num = typeof value === 'number' ? value : Number(value);
      // A non-numeric string is left as-is on purpose — @IsNumber/@IsInt
      // will reject it with a clear "must be a number" reason, which is
      // more useful to the importing user than this function silently
      // dropping the column.
      normalized[field] = Number.isNaN(num) ? value : num;
    } else if (enumFields.includes(field) && typeof value === 'string') {
      normalized[field] = value.toUpperCase().replace(/[\s-]+/g, '_');
    } else {
      normalized[field] = value;
    }
  }

  return normalized;
}
