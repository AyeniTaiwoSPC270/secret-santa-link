// Keep in step with create_group() in supabase/migrations/0001_init.sql (budget.test.ts checks).
export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'TRY', 'BRL', 'MXN',
  'ZAR', 'NGN', 'GHS', 'KES', 'EGP', 'AED', 'SAR', 'INR', 'PKR', 'PHP', 'SGD', 'MYR', 'HKD', 'JPY', 'CNY',
] as const;

/** Shows the code, not the symbol: $ and ¥ each stand for several currencies. */
export function formatBudget(amount: number, currency: string, locale?: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

const EURO = 'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK'.split(' ');
/** A starting point for the currency menu, from the browser's language. The first two letters of most codes are the country. */
export function guessCurrency(language: string): string {
  const region = /-([A-Z]{2})\b/.exec(language)?.[1];
  if (!region) return 'USD';
  if (EURO.includes(region)) return 'EUR';
  return CURRENCIES.find((c) => c.startsWith(region)) ?? 'USD';
}
