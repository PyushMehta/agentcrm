export interface CustomFieldValueError {
  field: string;
  reason: string;
}

export interface CustomFieldValidationResult {
  valid: boolean;
  errors: CustomFieldValueError[];
  /** Coerced, ready-to-persist values — e.g. `"42"` → `42`, `"true"` →
   * `true`, a bare date string → its ISO 8601 form; defaults filled in
   * for any full (non-partial) validation. Only ever contains keys that
   * passed validation — an unknown or invalid key is reported as an
   * error instead and never appears here. */
  values: Record<string, unknown>;
  /** Keys the caller explicitly set to `null` — "remove this custom
   * field's value" — see CustomFieldValidator's doc comment on
   * update/merge semantics. */
  deletedKeys: string[];
}
