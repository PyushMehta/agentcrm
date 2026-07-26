import { Injectable } from '@nestjs/common';
import type { CustomField, CustomFieldEntityType } from '@prisma/client';
import { CustomFieldsRepository } from '../repositories/custom-fields.repository';
import { buildZodSchema } from '../utils/build-zod-schema.util';
import type { CustomFieldValidationResult } from '../interfaces/custom-field-value.interface';

/**
 * Validates a `customFields` value object against the caller's live
 * `CustomField` definitions for one entity type — called from
 * `ContactsService`/`CompaniesService`/`DealsService.create()`/
 * `update()` (the brief's "Called from ContactsService.createContact()")
 * and, for Sprint 16 integration, `ImportService`. This is the ONE
 * cross-module surface `CustomFieldsModule` exports — every other
 * caller reaches custom-field validation through this class, never
 * through `CustomFieldsRepository` directly, same "only a Service (or,
 * here, a Validator playing that role) crosses a module boundary" rule
 * every other module in this codebase follows.
 *
 * `partial` distinguishes CREATE from UPDATE semantics — the brief's
 * constraint #6 ("Making a field required only applies to new records"):
 * - `partial: false` (create): every currently-required field must end
 *   up with a value, from the input or the definition's `defaultValue`
 *   — a required field with neither is a validation error.
 * - `partial: true` (update): only the keys actually present in the
 *   input are checked (type/constraint validation still applies to
 *   them) — a required field simply absent from a PATCH body is never
 *   an error, so a pre-existing record never becomes "invalid" the
 *   moment an unrelated field on it changes.
 *
 * A `null` value for a known field means "clear this custom field" —
 * returned in `deletedKeys`, never in `values` — see the calling
 * Service's merge logic (`Contact.customFields` is one JSON blob, not a
 * set of independently nullable columns, so "delete key X, leave every
 * other key untouched" has to be expressed this way).
 */
@Injectable()
export class CustomFieldValidator {
  constructor(
    private readonly customFieldsRepository: CustomFieldsRepository,
  ) {}

  async validateCustomFields(
    organizationId: string,
    entityType: CustomFieldEntityType,
    customFields: Record<string, unknown> | undefined | null,
    options?: { partial?: boolean },
  ): Promise<CustomFieldValidationResult> {
    const partial = options?.partial ?? false;
    const input = customFields ?? {};
    const definitions = await this.customFieldsRepository.findAllActive(
      organizationId,
      entityType,
    );
    const defsByName = new Map(definitions.map((def) => [def.name, def]));

    const errors: CustomFieldValidationResult['errors'] = [];
    const values: Record<string, unknown> = {};
    const deletedKeys: string[] = [];

    for (const [key, rawValue] of Object.entries(input)) {
      const def = defsByName.get(key);
      if (!def) {
        errors.push({
          field: key,
          reason: `Unknown custom field "${key}" — no definition exists for this field.`,
        });
        continue;
      }
      if (rawValue === null) {
        deletedKeys.push(key);
        continue;
      }
      this.validateOne(def, rawValue, values, errors);
    }

    if (!partial) {
      for (const def of definitions) {
        if (Object.prototype.hasOwnProperty.call(input, def.name)) continue;
        if (def.defaultValue !== null) {
          this.validateOne(def, def.defaultValue, values, errors);
        } else if (def.required) {
          errors.push({
            field: def.name,
            reason: `"${def.label}" is required.`,
          });
        }
      }
    }

    return { valid: errors.length === 0, errors, values, deletedKeys };
  }

  /** Used by `ExportService` (Sprint 16 integration) to add one dynamic
   * CSV column per active definition. A thin passthrough to the same
   * Repository lookup this class already uses for its own validation
   * sweep — kept on `CustomFieldValidator` rather than adding
   * `CustomFieldsService` to this module's exports, so the definition-
   * CRUD surface stays private to `custom-fields.module.ts` and its own
   * Controller (see that module's class comment). */
  getActiveDefinitions(
    organizationId: string,
    entityType: CustomFieldEntityType,
  ): Promise<CustomField[]> {
    return this.customFieldsRepository.findAllActive(
      organizationId,
      entityType,
    );
  }

  private validateOne(
    def: CustomField,
    rawValue: unknown,
    values: Record<string, unknown>,
    errors: CustomFieldValidationResult['errors'],
  ): void {
    const result = buildZodSchema(def).safeParse(rawValue);
    if (result.success) {
      values[def.name] = result.data;
    } else {
      errors.push({
        field: def.name,
        reason: result.error.issues.map((issue) => issue.message).join('; '),
      });
    }
  }
}
