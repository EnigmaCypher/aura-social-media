const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Short relative time: "now", "5m", "3h", "2d", "Mar 4", "Mar 4, 2024". */
export function timeAgo(ts, now = Date.now()) {
  const diff = Math.max(0, now - ts);
  if (diff < MIN) return 'now';
  if (diff < HOUR) return `${Math.floor(diff / MIN)}m`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h`;
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)}d`;
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function lastSeenText(ts, now = Date.now()) {
  if (!ts) return 'Offline';
  const diff = now - ts;
  if (diff < MIN) return 'Active just now';
  if (diff < HOUR) return `Active ${Math.floor(diff / MIN)}m ago`;
  if (diff < DAY) return `Active ${Math.floor(diff / HOUR)}h ago`;
  if (diff < 7 * DAY) return `Active ${Math.floor(diff / DAY)}d ago`;
  return 'Offline';
}

export const clockTime = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export function fullDate(ts) {
  return new Date(ts).toLocaleString(undefined, {
    hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric', year: 'numeric',
  });
}

export const monthYear = (ts) => new Date(ts).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

/** Label for a day divider in chat. */
export function dayLabel(ts, now = Date.now()) {
  const d = new Date(ts);
  const today = new Date(now);
  const yesterday = new Date(now - DAY);
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  if (now - ts < 7 * DAY) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export const isSameDay = (a, b) => sameDay(new Date(a), new Date(b));

export function compactNumber(n) {
  if (n < 1000) return String(n);
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}
