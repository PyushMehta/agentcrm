/**
 * Strips empty-string/undefined values out of a form's `customFields`
 * bucket before it's sent as part of a Create/Update input — same
 * "blank means not provided" convention every built-in field on these
 * forms already follows (see `ContactForm`'s `optional()` helper).
 *
 * Note: this means clearing a custom field's value back to blank in
 * the Edit form OMITS it from the PATCH body (the previously-saved
 * value is left untouched) rather than actively clearing it — there's
 * no "clear this field" control in this sprint's UI. The API itself
 * fully supports clearing (`customFields: { name: null }` deletes that
 * key — see `CustomFieldValidator`'s doc comment); a dedicated
 * clear-value control is a natural, small follow-up.
 */
export function cleanCustomFields(
  value: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const cleaned: Record<string, unknown> = {};
  for (const [key, fieldValue] of Object.entries(value)) {
    if (fieldValue === undefined || fieldValue === null) continue;
    if (typeof fieldValue === 'string' && fieldValue.trim() === '') continue;
    cleaned[key] = fieldValue;
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}
