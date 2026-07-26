import { z } from 'zod';
import type { CustomField } from '@prisma/client';

const PHONE_PATTERN = /^[+0-9()\-.\s]{5,30}$/;

export type CustomFieldConstraintFields = Pick<
  CustomField,
  'type' | 'minLength' | 'maxLength' | 'minValue' | 'maxValue' | 'options'
>;

/**
 * Builds a Zod schema for ONE `CustomField` definition's value — the
 * brief's "buildZodSchema(customFieldType, constraints)." Zod is used
 * here (and nowhere else in this codebase) specifically because the
 * schema's shape isn't known until runtime — it's built from a live
 * `CustomField` database row, per Organization, per field — a
 * fundamentally different problem from every other DTO in this app,
 * whose shape is fixed at compile time and validated with
 * class-validator (see apps/api/src/import-export/utils/
 * validate-against-dto.util.ts for that established pattern, which this
 * deliberately does NOT reuse — a decorated class can't represent
 * "whatever fields this Organization happens to have defined today").
 *
 * Assumes the value is PRESENT — "is this field required, and is a
 * value missing" is a definition-list-level concern handled by
 * `CustomFieldValidator`, not by this single-field schema.
 */
export function buildZodSchema(field: CustomFieldConstraintFields) {
  switch (field.type) {
    case 'TEXT': {
      let schema = z.string();
      if (field.minLength !== null) {
        schema = schema.min(
          field.minLength,
          `must be at least ${field.minLength} characters.`,
        );
      }
      if (field.maxLength !== null) {
        schema = schema.max(
          field.maxLength,
          `must be at most ${field.maxLength} characters.`,
        );
      }
      return schema;
    }
    case 'NUMBER': {
      let schema = z.coerce.number('must be a number.');
      if (field.minValue !== null) {
        schema = schema.min(
          field.minValue,
          `must be at least ${field.minValue}.`,
        );
      }
      if (field.maxValue !== null) {
        schema = schema.max(
          field.maxValue,
          `must be at most ${field.maxValue}.`,
        );
      }
      return schema;
    }
    case 'DATE':
      // Stored as an ISO 8601 string — JSON (and therefore the
      // `customFields` JSONB column) has no native Date type.
      return z.coerce
        .date('must be a valid date.')
        .transform((d) => d.toISOString());
    case 'SELECT': {
      const options = ((field.options as string[] | null) ?? []).filter(
        (option): option is string => typeof option === 'string',
      );
      if (options.length === 0) {
        return z.string().refine(() => false, 'has no configured options.');
      }
      return z.enum(options as [string, ...string[]]);
    }
    case 'CHECKBOX':
      // CSV/import values arrive as strings ("true"/"false"/"1"); a
      // real JSON body may already send a boolean — both are accepted.
      return z.preprocess((value) => {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') {
          return value.toLowerCase() === 'true' || value === '1';
        }
        return value;
      }, z.boolean());
    case 'EMAIL':
      return z.string().email('must be a valid email address.');
    case 'URL':
      return z.string().url('must be a valid URL.');
    case 'PHONE':
      return z.string().regex(PHONE_PATTERN, 'must look like a phone number.');
  }
}
