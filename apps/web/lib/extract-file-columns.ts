/**
 * Reads just enough of an uploaded file, client-side, to list its
 * source columns for the field-mapping UI — a naive first-line CSV
 * split (good enough for header names; genuine values with embedded
 * commas are never touched here) or a JSON array's first object's
 * keys. The REAL, authoritative parse of the full file happens
 * server-side via `csv-parse`/`JSON.parse` in ImportService — this is
 * only ever used to populate a dropdown before anything is submitted.
 */
export async function extractFileColumns(file: File): Promise<string[]> {
  const text = await file.text();

  if (file.name.toLowerCase().endsWith('.json')) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (
        Array.isArray(parsed) &&
        parsed.length > 0 &&
        typeof parsed[0] === 'object'
      ) {
        return Object.keys(parsed[0] as Record<string, unknown>);
      }
    } catch {
      return [];
    }
    return [];
  }

  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  return firstLine
    .split(',')
    .map((column) => column.trim().replace(/^["']|["']$/g, ''))
    .filter((column) => column.length > 0);
}
