import type { Quote } from "../data";
import { money, signedPercent } from "../lib/priceFormat";

// S3-01: a table's price cell on Market Health and the Watchlist. It shows the licensed close
// the dashboard API serves (decision 119), its change, and "Older price" when the close is more
// than 7 days old. With no licensed close it says "Price unavailable" and never shows a number.
// undefined means the prices are still loading.
export default function PriceCell({ quote }: { quote: Quote | null | undefined }) {
  if (quote === undefined) return <span className="loading-bar loading-metric" aria-label="Loading price" />;
  if (quote === null) return <span className="price-cell-unavailable">Price unavailable</span>;
  const { changePercent: percent } = quote;
  return <span className="price-cell">
    <strong>{money(quote.close, "USD")}</strong>
    {percent !== null && <small className={percent > 0 ? "metric-positive" : percent < 0 ? "metric-negative" : ""}>{signedPercent(percent)}</small>}
    {quote.stale && <span className="price-cell-stale">Older price</span>}
  </span>;
}
