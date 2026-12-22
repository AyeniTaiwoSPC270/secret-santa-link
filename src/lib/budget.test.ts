import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { CURRENCIES, formatBudget, guessCurrency } from './budget';

test('the currency list matches the database', () => {
  const sql = readFileSync('supabase/migrations/0001_init.sql', 'utf8');
  const list = sql.match(/p_budget_currency not in \(([^)]+)\)/)![1].match(/[A-Z]{3}/g);
  expect(list).toEqual([...CURRENCIES]);
});
test('shows whole amounts with the currency', () => {
  // the code, not the symbol: $ and ¥ each mean several currencies
  expect(formatBudget(25, 'USD', 'en-US')).toBe('USD\u00a025');
  expect(formatBudget(3000, 'JPY', 'en-US')).toBe('JPY\u00a03,000');
  expect(formatBudget(5, 'XXX1', 'en-US')).toBe('5 XXX1');
});
test('guesses a currency from the language region and falls back to USD', () => {
  expect(guessCurrency('en-GB')).toBe('GBP');
  expect(guessCurrency('de-DE')).toBe('EUR');
  expect(guessCurrency('en')).toBe('USD');
  expect(guessCurrency('')).toBe('USD');
});
