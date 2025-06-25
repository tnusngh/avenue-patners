/**
 * Most ISO 4217 codes start with the same two letters as their ISO 3166 country code (e.g.
 * USD → US, INR → IN, AUD → AU). You can use that pattern if you don’t need perfect coverage:
 */
export function getLocaleFromCurrency(currency: string): string {
  // e.g. "INR" → "IN", "USD" → "US", "AUD" → "AU"
  const region = currency.slice(0, 2).toUpperCase();
  // default to English in that region
  return `en-${region}`;
}

/**
 * Get currency sign from currency code
 * @param currency code of the currency
 */
export function getCurrencySignFromCode(currency: string): string {
  const locale = getLocaleFromCurrency(currency);

  return new Intl.NumberFormat([locale, "en-US"], {
    style: "currency",
    currency,
    currencyDisplay: "symbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(0)[0];
}
