/**
 * Classic Levenshtein edit distance — the number of single-character
 * insertions/deletions/substitutions needed to turn `a` into `b`. Used
 * only for fuzzy NAME matching (see `rule-based-matcher.util.ts`) —
 * emails/phones are compared by exact match, never fuzzily, per the
 * brief's "conservative matching, high precision" constraint. A plain
 * O(n*m) dynamic-programming table, no external dependency — this
 * codebase has never taken on a string-distance library for anything
 * else, and the strings compared here (person/company names) are short
 * enough that the naive algorithm is not a performance concern.
 */
export function levenshteinDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  // A flat 1D array standing in for the 2D DP table (`table[i * cols +
  // j]` instead of `table[i][j]`) — TypeScript's `noUncheckedIndexedAccess`
  // treats every array read as possibly-`undefined`, which a nested
  // array-of-arrays makes tedious to satisfy without non-null
  // assertions on every access; a flat array + one small `at` helper
  // (below) keeps every read provably in-bounds by construction
  // instead.
  const table = new Array<number>(rows * cols).fill(0);
  const at = (i: number, j: number): number => table[i * cols + j] ?? 0;
  const set = (i: number, j: number, value: number): void => {
    table[i * cols + j] = value;
  };

  for (let i = 0; i < rows; i++) set(i, 0, i);
  for (let j = 0; j < cols; j++) set(0, j, j);

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      set(
        i,
        j,
        Math.min(
          at(i - 1, j) + 1, // deletion
          at(i, j - 1) + 1, // insertion
          at(i - 1, j - 1) + cost, // substitution
        ),
      );
    }
  }

  return at(rows - 1, cols - 1);
}

/**
 * Normalizes Levenshtein distance into a 0-1 similarity ratio (1 =
 * identical, 0 = completely different) so it can be combined with other
 * signals on the same scale a rule-based score already uses (0-100 —
 * see `rule-based-matcher.util.ts`). Case-insensitive and
 * whitespace-trimmed — "John Doe" vs "john doe " should score 1.0, not
 * be penalized for formatting differences no CRM user would consider
 * meaningful.
 */
export function nameSimilarity(a: string, b: string): number {
  const normalizedA = a.trim().toLowerCase();
  const normalizedB = b.trim().toLowerCase();
  if (normalizedA === normalizedB) return 1;
  if (normalizedA.length === 0 || normalizedB.length === 0) return 0;

  const distance = levenshteinDistance(normalizedA, normalizedB);
  const maxLength = Math.max(normalizedA.length, normalizedB.length);
  return 1 - distance / maxLength;
}
