// A gift date is a plain calendar date, YYYY-MM-DD, shown as written: never converted between time zones.
const pad = (n: number) => String(n).padStart(2, '0');

/** The date at UTC midnight, so formatting it in UTC gives back exactly what was written. */
export function parseDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
}

/** The local calendar date of a moment. */
export const toDateString = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function addMonths(d: Date, months: number): Date {
  const last = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), last));
}

export function formatDate(s: string, locale?: string): string {
  const d = parseDate(s);
  return d ? new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d) : s;
}

export function daysUntil(s: string, now = new Date()): number {
  const [a, b] = [parseDate(s), parseDate(toDateString(now))];
  return a && b ? Math.round((a.getTime() - b.getTime()) / 86400000) : 0;
}
