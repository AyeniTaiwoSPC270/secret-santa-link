import { parseDate } from './dates';

const esc = (s: string) => s.replace(/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/g, '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');

/** Calendar files wrap at 75 bytes, never inside a character. */
function fold(line: string): string[] {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > 75) { out.push(cur); cur = ' '; bytes = 1; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out;
}

const compact = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

/** An all-day event on the gift date. Calendars get shared, so it never says who the gift is for. Pass the join link only. */
export function buildIcs(a: { slug: string; title: string; url: string; date: string; now: Date }): string {
  const day = parseDate(a.date);
  if (!day) throw new Error('bad date');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Secret Santa Link//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${a.slug}@secret-santa-link`,
    `DTSTAMP:${a.now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART;VALUE=DATE:${compact(day)}`, `DTEND;VALUE=DATE:${compact(new Date(day.getTime() + 86400000))}`,
    `SUMMARY:${esc(a.title)}`, `DESCRIPTION:${esc(`Bring your gift. Open the link to see who it is for.\n${a.url}`)}`,
    'BEGIN:VALARM', 'TRIGGER:-P3D', 'ACTION:DISPLAY', 'DESCRIPTION:Get your Secret Santa gift ready', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].flatMap(fold).join('\r\n') + '\r\n';
}
