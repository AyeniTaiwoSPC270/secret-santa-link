import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateName, validateGroupName, validateWishlist, validateBudget, validateGiftDate, nameKey, codeKey, LIMITS } from './validate';

const err = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);

describe('names', () => {
  it('trims and collapses spaces', () => expect(validateName('  Ada \n  Lee ')).toEqual({ ok: true, value: 'Ada Lee' }));
  it('counts code points, not bytes', () => {
    expect(validateName('🎁'.repeat(LIMITS.name)).ok).toBe(true);
    expect(err(validateName('🎁'.repeat(LIMITS.name + 1)))).toBe('Keep your name to 30 characters.');
  });
  it.each(['', '   ', '\u200b\u2060\u{e0061}', '\u0000', '\ud800'])('rejects blank %j', (s) => expect(err(validateName(s))).toBe('Write your name.'));
  it('keeps joined emoji whole but drops text-direction tricks', () => {
    expect(validateName('👩\u200d👧')).toEqual({ ok: true, value: '👩\u200d👧' });
    expect(validateName('\u202eAda')).toEqual({ ok: true, value: 'Ada' });
  });
  it('drops characters the database would choke on and log', () => expect(validateName('A\u0000d\ud83ca')).toEqual({ ok: true, value: 'Ada' }));
  it('matches names the way the database does', () => {
    const key = nameKey('José Ruiz');
    for (const n of ['josé ruiz', '  JOSÉ   ruiz ', 'Jose\u0301 Ruiz', 'Jo\u200bsé Ruiz', 'José\u00a0Ruiz', 'Ｊｏｓé Ruiz', '\u202eJosé Ruiz', 'Jose\u034f\u0301 Ruiz', 'José Ruiz\u{e0061}', 'José\ufff9 Ruiz']) expect(nameKey(n)).toBe(key);
    expect(nameKey('José R')).not.toBe(key);
  });
});

describe('links', () => {
  it.each(['see https://x.y', 'www.shop', 'go to shop.com now', 'bit.ly/abc', 'SHOP.COM', 'shop\u200b.com', 'shop\u{e0061}.com', 'ｓｈｏｐ．ｃｏｍ', 'x.xyz'])('rejects %j', (s) => {
    expect(err(validateWishlist(s))).toBe('Write your wishlist without a link.');
    expect(err(validateName(s))).toBe('Write your name without a link.');
    expect(err(validateGroupName(s))).toBe('Write your group name without a link.');
  });
  it('allows ordinary text', () => expect(validateWishlist('Socks, size 9.5. No candles.').ok).toBe(true));
});

describe('wishlist, budget and date', () => {
  it('an empty wishlist is fine', () => expect(validateWishlist('  ')).toEqual({ ok: true, value: null }));
  it('caps the wishlist at 140', () => expect(err(validateWishlist('w'.repeat(141)))).toBe('Keep your wishlist to 140 characters.'));
  it.each([['', null], ['25', 25], [' 25 ', 25], [25, 25], [null, null]])('budget %j is %j', (raw, value) => expect(validateBudget(raw as any)).toEqual({ ok: true, value }));
  it.each(['0', '-3', '2.5', '100001', 'ten'])('rejects budget %j', (raw) => expect(err(validateBudget(raw))).toBe('Choose a budget from 1 to 100000, in whole numbers.'));
  const today = new Date(2026, 11, 22, 23, 30);
  it('accepts no date, today and 18 months ahead', () => {
    expect(validateGiftDate('', today)).toEqual({ ok: true, value: null });
    expect(validateGiftDate('2026-12-22', today).ok).toBe(true);
    expect(validateGiftDate('2028-06-22', today).ok).toBe(true);
  });
  it('rejects the past, the far future and nonsense', () => {
    expect(err(validateGiftDate('2026-12-21', today))).toBe("Choose a gift date that hasn't passed.");
    expect(err(validateGiftDate('2028-06-23', today))).toBe('Choose a gift date within 18 months.');
    expect(err(validateGiftDate('soon', today))).toBe('Choose a gift date from the calendar.');
  });
});

it('the invisible-character list is the same in the database', () => {
  const codes = (s: string) => s.replace(/\\u\{([0-9a-f]+)\}|\\U([0-9a-f]{8})|\\u([0-9a-f]{4})/gi, (_, a, b, c) => (a ?? b ?? c).replace(/^0+/, '') + ' ');
  const ts = readFileSync('src/lib/validate.ts', 'utf8').match(/INVISIBLE = \/\[([^\]]+)\]/)![1];
  const sql = readFileSync('supabase/migrations/0001_init.sql', 'utf8').match(/'\[(\\u00ad[^\]]+)\]'/)![1];
  expect(codes(ts)).toBe(codes(sql));
});

it('recovery codes ignore case, spaces and dashes', () => expect(codeKey(' ab3d - 9xyz')).toBe('AB3D9XYZ'));
