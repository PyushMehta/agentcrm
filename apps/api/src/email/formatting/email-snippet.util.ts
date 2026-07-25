const SNIPPET_MAX_CHARS = 160;

/**
 * Builds the short preview text an Inbox row shows without the client ever
 * needing to load a full body — plain text preferred, HTML stripped of
 * tags as a fallback (a message with only an HTML body still gets a
 * readable snippet). Collapsed whitespace keeps a snippet on one line
 * regardless of the source body's formatting.
 */
export function buildEmailSnippet(
  bodyText: string | null,
  bodyHtml: string | null,
): string | null {
  const source = bodyText ?? stripHtml(bodyHtml);
  if (!source) {
    return null;
  }
  const collapsed = source.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) {
    return null;
  }
  return collapsed.length > SNIPPET_MAX_CHARS
    ? `${collapsed.slice(0, SNIPPET_MAX_CHARS - 1)}…`
    : collapsed;
}

function stripHtml(html: string | null): string | null {
  if (!html) {
    return null;
  }
  return html.replace(/<[^>]*>/g, ' ');
}
