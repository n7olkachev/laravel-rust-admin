/** Formatting shared by the table, the record view, and the dashboard. */

const DAY_MS = 86_400_000;

function parseDate(value: unknown): Date | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  // A calendar date has no time zone. Parsed as-is it would be UTC midnight, which is the day
  // before in every zone west of Greenwich, so read it as a local date instead.
  const text = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** `Dec 2, 2026`, or the value unchanged when it isn't a date. */
export function formatDate(value: unknown): string {
  const date = parseDate(value);
  if (!date) return String(value);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** `Dec 2, 10:15 AM`, with the year when it isn't this year. */
export function formatDateTime(value: unknown): string {
  const date = parseDate(value);
  if (!date) return String(value);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** `3 hours ago`, falling back to the date once it's more than a month away. */
export function formatRelative(value: unknown): string {
  const date = parseDate(value);
  if (!date) return String(value);

  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const magnitude = Math.abs(seconds);
  const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  if (magnitude < 45) return relative.format(0, 'second');
  if (magnitude < 3600) return relative.format(Math.round(seconds / 60), 'minute');
  if (magnitude < DAY_MS / 1000) return relative.format(Math.round(seconds / 3600), 'hour');
  if (magnitude < (30 * DAY_MS) / 1000) return relative.format(Math.round(seconds / (DAY_MS / 1000)), 'day');
  return formatDate(value);
}

/** A number with thousands separators. Text that isn't a number is returned unchanged. */
export function formatNumber(value: unknown): string {
  if (typeof value === 'number') return value.toLocaleString();
  const text = String(value);
  // Digits beyond what a double holds would be rounded, so only reformat what parses exactly.
  if (!/^-?\d+(\.\d+)?$/.test(text)) return text;
  const [whole, fraction] = text.split('.');
  const negative = whole.startsWith('-');
  const digits = negative ? whole.slice(1) : whole;
  const grouped = BigInt(digits).toLocaleString();
  if (fraction === undefined) return `${negative ? '-' : ''}${grouped}`;
  const decimal = (1.1).toLocaleString().charAt(1);
  return `${negative ? '-' : ''}${grouped}${decimal}${fraction}`;
}

export function formatCurrency(value: unknown, currency: string): string {
  const amount = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(amount)) return String(value);
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    // An unknown currency code.
    return `${formatNumber(value)} ${currency}`;
  }
}

/**
 * Reads a column's value from a record. A column's name is a field of the record, or a dotted
 * path into a loaded relationship, such as `customer.name`.
 */
export function lookup(record: Record<string, unknown>, path: string): unknown {
  let value: unknown = record;
  for (const key of path.split('.')) {
    if (value === null || typeof value !== 'object') return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/** Words that are written in capitals wherever they appear in a name. */
const ACRONYMS = new Set(['id', 'url', 'ip', 'sku', 'api', 'uuid']);

/** `in_review` as `In review`, and `customer_id` as `Customer ID`. */
export function humanize(value: string): string {
  const words = value
    .split(/[_\-.\s]+/)
    .filter(Boolean)
    .map((word) => (ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word));
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Whether a value reads as an instant, such as `2026-12-01T18:44:03Z`. */
export function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) && !Number.isNaN(Date.parse(value));
}

/**
 * The row actions to offer for a record: the resource's actions that the server says apply to
 * this record, and that this user may run on it.
 */
export function actionsFor<T extends { name: string }>(actions: T[], record: { actions: string[] }): T[] {
  return actions.filter((action) => record.actions.includes(action.name));
}

/** What went wrong, in words fit for a notification. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}
