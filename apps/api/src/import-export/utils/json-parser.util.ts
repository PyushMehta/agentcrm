import { BadRequestException } from '@nestjs/common';

/**
 * Parses a raw JSON file buffer into an array of plain objects — the
 * brief's "validates array of objects." A JSON import file must be a
 * top-level array; a single object or a primitive is rejected with a
 * clear message rather than silently wrapped, same "never guess what
 * the caller meant" posture as `parseCsv`.
 */
export function parseJson(buffer: Buffer): Record<string, unknown>[] {
  let data: unknown;
  try {
    data = JSON.parse(buffer.toString('utf8'));
  } catch (err) {
    throw new BadRequestException(
      `Could not parse JSON file: ${err instanceof Error ? err.message : 'invalid JSON'}.`,
    );
  }

  if (!Array.isArray(data)) {
    throw new BadRequestException(
      'JSON import file must be a top-level array of objects.',
    );
  }

  for (const [index, item] of data.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new BadRequestException(
        `JSON import file's element at index ${index} is not a plain object.`,
      );
    }
  }

  return data as Record<string, unknown>[];
}
