/**
 * Small, native-`Intl`-based date formatting helpers for the Activities
 * timeline — no date library dependency, consistent with the rest of the
 * app's use of plain `Date`/`Intl` (see Contacts/Companies list pages).
 */

const RELATIVE_FORMATTER = new Intl.RelativeTimeFormat('en', {
  numeric: 'auto',
});
const DATE_GROUP_FORMATTER = new Intl.DateTimeFormat('en', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
const TIME_FORMATTER = new Intl.DateTimeFormat('en', {
  hour: 'numeric',
  minute: '2-digit',
});

/** "3m ago", "2h ago", "Yesterday", "5d ago" — falls back to a short
 * absolute date once it's more than a week old, where "N weeks ago"
 * stops being useful at a glance. */
export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMs = date.getTime() - Date.now();
  const diffMinutes = Math.round(diffMs / 60000);

  if (Math.abs(diffMinutes) < 1) return 'Just now';
  if (Math.abs(diffMinutes) < 60)
    return RELATIVE_FORMATTER.format(diffMinutes, 'minute');

  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24)
    return RELATIVE_FORMATTER.format(diffHours, 'hour');

  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 7) return RELATIVE_FORMATTER.format(diffDays, 'day');

  return DATE_GROUP_FORMATTER.format(date);
}

/** "Today", "Yesterday", or a full date — the label a timeline groups
 * Activities under, keyed by calendar day in the viewer's local time. */
export function formatDateGroupLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (isSameDay(date, today)) return 'Today';
  if (isSameDay(date, yesterday)) return 'Yesterday';
  return DATE_GROUP_FORMATTER.format(date);
}

/** A stable, sortable key for grouping — calendar day in local time. */
export function dateGroupKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function formatTime(iso: string): string {
  return TIME_FORMATTER.format(new Date(iso));
}

const CURRENCY_FORMATTER_CACHE = new Map<string, Intl.NumberFormat>();

/** Formats a Deal's `value` (a decimal string, see packages/types/src/
 * deals.ts's BigInt-safety note) as a localized currency amount, e.g.
 * "$50,000". Falls back to a plain formatted number if `currency` is
 * missing or isn't a recognized ISO 4217 code (Intl throws on unknown
 * codes) rather than crashing the card that's rendering it. */
export function formatCurrency(
  value: string | null,
  currency: string | null,
): string {
  if (value === null) return '—';
  const amount = Number(value);
  const code = currency ?? 'USD';
  try {
    let formatter = CURRENCY_FORMATTER_CACHE.get(code);
    if (!formatter) {
      formatter = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
        maximumFractionDigits: 0,
      });
      CURRENCY_FORMATTER_CACHE.set(code, formatter);
    }
    return formatter.format(amount);
  } catch {
    return `${amount.toLocaleString()} ${code}`;
  }
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
