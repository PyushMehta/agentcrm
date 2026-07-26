import type { CustomFieldValidationResult } from '../interfaces/custom-field-value.interface';

/**
 * Applies a `{ partial: true }` `CustomFieldValidator` result onto an
 * entity's existing `customFields` JSON — shared by
 * `ContactsService`/`CompaniesService`/`DealsService.update`, all three
 * of which face the identical "one JSON blob, only some keys touched by
 * this PATCH" problem: `Contact.customFields` isn't a set of
 * independently nullable columns, so "clear key X, leave every other
 * key exactly as it was" has to be expressed as a full-object
 * read-modify-write. A pure, stateless function (no DB access, no DI) —
 * imported directly across the module boundary rather than routed
 * through a Service, the same way `PrismaTransactionClient`'s TYPE is
 * imported directly from `prisma/prisma.service` rather than via a
 * provider; there's no hidden coupling to guard against when nothing
 * here holds state or talks to the database.
 */
export function mergeCustomFields(
  existing: Record<string, unknown> | null | undefined,
  validation: Pick<CustomFieldValidationResult, 'values' | 'deletedKeys'>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...(existing ?? {}) };
  for (const key of validation.deletedKeys) {
    delete merged[key];
  }
  Object.assign(merged, validation.values);
  return merged;
}
