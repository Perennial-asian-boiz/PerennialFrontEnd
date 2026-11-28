// S3-01: how the Price Breakdown writes money, changes and trading days.

export function money(value: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(value);
}

// A trading day (YYYY-MM-DD) as written, never shifted by the viewer's time zone.
export function tradingDay(value: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00Z`));
}

// "+$7.59 (+4.16%)", or "−$2.17 (−1.18%)" with a real minus sign.
export function signedChange(change: number, percent: number, currency: string): string {
  const sign = change > 0 ? "+" : change < 0 ? "−" : "";
  return `${sign}${money(Math.abs(change), currency)} (${sign}${Math.abs(percent).toFixed(2)}%)`;
}

// "+1.24%", or "−1.18%" with a real minus sign.
export function signedPercent(percent: number): string {
  const sign = percent > 0 ? "+" : percent < 0 ? "−" : "";
  return `${sign}${Math.abs(percent).toFixed(2)}%`;
}

// The line under a table of prices: "Prices: Finnhub · Close of Nov 13, 2026", naming every
// source shown and the newest trading day. Null when the table shows no price.
export function priceFootnote(quotes: { source: string; asOf: string }[]): string | null {
  if (quotes.length === 0) return null;
  const sources = [...new Set(quotes.map((quote) => quote.source))].sort().join(", ");
  const newest = quotes.map((quote) => quote.asOf).sort().at(-1)!;
  return `Prices: ${sources} · Close of ${tradingDay(newest)}`;
}
