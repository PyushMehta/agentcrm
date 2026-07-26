import { parse } from 'csv-parse/sync';
import { BadRequestException } from '@nestjs/common';

/**
 * Parses a raw CSV file buffer into an array of plain objects keyed by
 * the header row — `columns: true` is what does that (row 1 becomes the
 * object keys, every later row becomes one object). `bom: true` strips
 * a leading UTF-8 byte-order mark, the single most common reason a
 * "valid" CSV exported from Excel fails to parse (the BOM otherwise
 * ends up glued to the first header's name). `trim: true` matches how
 * a human re-typing a mapping would expect column names to behave — "
 * First Name " and "First Name" should map the same way.
 *
 * Never trusts the file's declared MIME type (browsers are inconsistent
 * about what they send for `.csv` — same reasoning as Sprint 9's
 * `DocumentsService.validateFile`) — this only ever runs the actual
 * bytes through a real parser and reports a clear error if that fails.
 */
export function parseCsv(buffer: Buffer): Record<string, string>[] {
  try {
    return parse(buffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
    });
  } catch (err) {
    throw new BadRequestException(
      `Could not parse CSV file: ${err instanceof Error ? err.message : 'unknown error'}.`,
    );
  }
}
