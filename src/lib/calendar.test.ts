import { test, expect } from 'vitest';
import { buildIcs } from './calendar';
import { formatDate, daysUntil } from './dates';

const base = { slug: 'abc234', title: 'Secret Santa: Office', url: 'https://x.test/#/g/abc234', date: '2026-12-31', now: new Date('2026-12-22T10:00:00Z') };
test('is an all-day event on the gift date, across a year end', () => {
  const ics = buildIcs(base);
  expect(ics).toContain('DTSTART;VALUE=DATE:20261231\r\n');
  expect(ics).toContain('DTEND;VALUE=DATE:20270101\r\n');
  expect(ics).toContain('UID:abc234@secret-santa-link\r\n');
  expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
});
test('a group name cannot inject calendar lines', () => {
  const ics = buildIcs({ ...base, title: 'hi\r\nBEGIN:VEVENT, a; b' });
  expect(ics.split('\r\n').filter((l) => l === 'BEGIN:VEVENT').length).toBe(1);
  expect(ics).toContain('\\, a\\; b');
});
test('long lines fold at 75 octets and keep the link', () => {
  const ics = buildIcs({ ...base, title: '🎁'.repeat(60) });
  for (const l of ics.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  expect(ics.replace(/\r\n /g, '')).toContain('https://x.test/#/g/abc234');
});
test('the date is shown as written in any time zone', () => {
  expect(formatDate('2026-12-24', 'en-GB')).toMatch(/^Thursday,? 24 December 2026$/);
});
test('counts whole days on the local calendar', () => {
  expect(daysUntil('2026-12-24', new Date(2026, 11, 22, 23, 59))).toBe(2);
  expect(daysUntil('2026-12-22', new Date(2026, 11, 22, 0, 1))).toBe(0);
  expect(daysUntil('2026-12-20', new Date(2026, 11, 22))).toBe(-2);
});
