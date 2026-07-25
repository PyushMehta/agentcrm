/**
 * Strips tags from an HTML string for safe plain-text display — used by
 * the Email viewer for a message whose body only has `bodyHtml` (no
 * `bodyText`). Never render `bodyHtml` directly via
 * `dangerouslySetInnerHTML`: a synced email's HTML is untrusted external
 * input (from whoever sent it), and doing so would be a stored-XSS vector
 * with no sanitizer in this project's dependencies. This mirrors the
 * backend's own tag-stripping approach in
 * apps/api/src/email/formatting/email-snippet.util.ts.
 */
export function stripHtmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
