/**
 * Converts an Organization name into a URL/identifier-safe slug.
 * Pure, stateless — no dependency on this being unique; uniqueness is
 * OrganizationsService's job (it appends a suffix on collision).
 */
const COMBINING_DIACRITICS = new RegExp('[\\u0300-\\u036f]', 'g');

export function slugify(input: string): string {
  const base = input
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(COMBINING_DIACRITICS, '') // strip diacritics left by NFKD
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return base.length > 0 ? base : 'organization';
}
