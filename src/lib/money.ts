/**
 * Money as most payment APIs send it: an integer amount in the currency's
 * minor units (sen, cents; whole yen for JPY) plus an ISO 4217 code.
 * RM29.20 is `{ amount: 2920, currency: 'MYR' }`.
 */
export interface Money {
  /** Whole minor units: 2920 for RM29.20. Never a float, so no rounding creeps in. */
  amount: number;
  /** ISO 4217 code, such as `'MYR'`. */
  currency: string;
}

const formatters = new Map<string, Intl.NumberFormat>();

/**
 * A cached currency formatter. Formatters are slow to create, and product
 * grids format hundreds of prices.
 */
function formatter(locale: string, currency: string): Intl.NumberFormat {
  const key = `${locale}|${currency}`;
  let nf = formatters.get(key);
  if (!nf) {
    nf = new Intl.NumberFormat(locale, { style: 'currency', currency });
    formatters.set(key, nf);
  }
  return nf;
}

/** How many decimal places a currency uses: 2 for MYR, 0 for JPY, 3 for BHD. */
export function currencyDigits(currency: string): number {
  return formatter('en', currency).resolvedOptions().maximumFractionDigits ?? 2;
}

/**
 * Formats minor-unit money for display, with the currency's own number of
 * decimals.
 *
 * Always pass the same locale on the server and in the browser; a locale taken
 * from the environment would differ between them and break hydration.
 *
 * @param money - The amount in minor units and its currency.
 * @param locale - A BCP 47 locale, such as `'en-MY'`.
 * @returns The formatted price, such as `"RM 29.20"`.
 *
 * @example
 * ```ts
 * formatMoney({ amount: 2920, currency: 'MYR' }, 'en-MY'); // "RM 29.20"
 * formatMoney({ amount: 500, currency: 'JPY' }, 'ja-JP'); // "￥500"
 * ```
 */
export function formatMoney(money: Money, locale = 'en'): string {
  const nf = formatter(locale, money.currency);
  const digits = nf.resolvedOptions().maximumFractionDigits ?? 2;
  return nf.format(money.amount / 10 ** digits);
}
