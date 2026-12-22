// Mirrors clean_text() and visible_text() in supabase/migrations/0001_init.sql.
import { addMonths, parseDate, toDateString } from './dates';

export const LIMITS = { groupName: 60, name: 30, wishlist: 140, budget: 100000, minMembers: 3, maxMembers: 50, monthsAhead: 18 } as const;

export type Result<T = string> = { ok: true; value: T } | { ok: false; error: string };
const no = (error: string) => ({ ok: false, error }) as const;

const SPACES = /[\s\u0001-\u0020\u007f-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g;
const DIRECTION = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
// a null or half an emoji breaks the request itself, and the database logs what it could not read
const BROKEN = /\u0000|\p{Cs}/gu;
const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\u{1d173}-\u{1d17a}\u{e0000}-\u{e0fff}]/gu;
const TLDS = 'com|net|org|io|co|ng|ly|me|app|xyz|link|info|biz|dev|gl|be|tv|to|ai|uk|us|ca|de|fr|so|shop|store|site|online|gg';
// scheme, www., or a bare domain with a known ending
const LINK = new RegExp(`(https?://|www\\.|[\\p{L}\\p{N}-]\\.(?:${TLDS})(?![\\p{L}\\p{N}]))`, 'iu');

/** What a reader sees: compatibility forms unified, invisible characters gone, spaces collapsed. */
const visible = (s: string) => s.replace(BROKEN, '').normalize('NFKC').replace(INVISIBLE, '').normalize('NFKC').replace(SPACES, ' ').trim();

/** Two names with the same key are the same person to the database. */
export const nameKey = (s: string): string => visible(s).toLowerCase();
/** Recovery codes are read aloud and retyped: case, spaces and dashes don't matter. */
export const codeKey = (s: string): string => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
export const countChars = (s: string): number => [...s].length;

function clean(raw: string, max: number, label: string): Result {
  const value = raw.replace(BROKEN, '').normalize('NFC').replace(DIRECTION, '').replace(SPACES, ' ').trim();
  const seen = visible(value);
  if (!seen) return no(`Write your ${label}.`);
  if (countChars(value) > max) return no(`Keep your ${label} to ${max} characters.`);
  if (LINK.test(seen)) return no(`Write your ${label} without a link.`);
  return { ok: true, value };
}

export const validateGroupName = (raw: string): Result => clean(raw, LIMITS.groupName, 'group name');
export const validateName = (raw: string): Result => clean(raw, LIMITS.name, 'name');
export const validateWishlist = (raw: string): Result<string | null> => (visible(raw) ? clean(raw, LIMITS.wishlist, 'wishlist') : { ok: true, value: null });

/** Number inputs hand back a number or null, text inputs a string. */
export function validateBudget(raw: string | number | null | undefined): Result<number | null> {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: true, value: null };
  const n = Number(s);
  if (!/^\d+$/.test(s) || n < 1 || n > LIMITS.budget) return no(`Choose a budget from 1 to ${LIMITS.budget}, in whole numbers.`);
  return { ok: true, value: n };
}

export function validateGiftDate(raw: string, now = new Date()): Result<string | null> {
  if (!raw) return { ok: true, value: null };
  if (!parseDate(raw)) return no('Choose a gift date from the calendar.');
  // plain dates compare correctly as text
  if (raw < toDateString(now)) return no("Choose a gift date that hasn't passed.");
  if (raw > toDateString(addMonths(now, LIMITS.monthsAhead))) return no(`Choose a gift date within ${LIMITS.monthsAhead} months.`);
  return { ok: true, value: raw };
}
