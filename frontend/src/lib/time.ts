/**
 * Turning timestamps into something a person reads without thinking.
 *
 * Everything the API sends is an ISO string, never a Date — JSON has no date
 * type, so a Date always arrives as text.
 */

const DAY_MS = 86_400_000;

/**
 * The API is not consistent about its timestamp format.
 *
 * Message rows come back as proper ISO ("2026-09-12T12:37:50.523Z") because the
 * pg driver hands the route a Date and JSON.stringify serialises it. But the
 * conversation list casts with `created_at::text`, which yields Postgres's own
 * shape — "2026-09-12 12:37:50.523296", with a space instead of the T and no
 * timezone at all.
 *
 * Browsers read a bare timestamp like that as *local* time. The database stores
 * UTC, so on a machine at UTC+7 every conversation would be stamped seven hours
 * off. Normalising to UTC here keeps the two formats agreeing until the backend
 * sends one shape (raised in docs/todo_backend.md).
 */
function parse(value: string | null): Date | null {
  if (!value) return null;

  const normalised = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(value)
    ? `${value.replace(' ', 'T')}Z`
    : value;

  const date = new Date(normalised);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Time against a message bubble. Just the clock — the day is carried by the
 * divider above it, so repeating the date on every message is noise.
 */
export function formatMessageTime(iso: string): string {
  const date = parse(iso);
  if (!date) return '';
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/** Heading between groups of messages from different days. */
export function formatDayDivider(iso: string): string {
  const date = parse(iso);
  if (!date) return '';

  const now = new Date();
  if (isSameDay(date, now)) return 'Today';

  const yesterday = new Date(now.getTime() - DAY_MS);
  if (isSameDay(date, yesterday)) return 'Yesterday';

  // Within the week, the weekday alone is enough to place it.
  if (now.getTime() - date.getTime() < 7 * DAY_MS) {
    return date.toLocaleDateString(undefined, { weekday: 'long' });
  }

  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Compact stamp for a conversation row, where space is tight. */
export function formatConversationTime(iso: string | null): string {
  const date = parse(iso);
  if (!date) return '';

  const now = new Date();
  if (isSameDay(date, now)) {
    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  if (now.getTime() - date.getTime() < 7 * DAY_MS) {
    return date.toLocaleDateString(undefined, { weekday: 'short' });
  }
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/**
 * "Last seen" in words.
 *
 * Exact timestamps are noise here — nobody needs to know somebody was online at
 * 14:32. Anything older than a week falls back to a date, because "23 days ago"
 * stops being easier to read than the date itself.
 */
export function formatLastSeen(iso: string | null): string {
  const seen = parse(iso);
  if (!seen) return iso ? 'Last seen at an unknown time' : 'Never seen online';

  const minutes = Math.floor((Date.now() - seen.getTime()) / 60000);

  if (minutes < 1) return 'Last seen just now';
  if (minutes < 60) return `Last seen ${minutes} minute${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last seen ${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `Last seen ${days} day${days === 1 ? '' : 's'} ago`;

  return `Last seen on ${seen.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })}`;
}
