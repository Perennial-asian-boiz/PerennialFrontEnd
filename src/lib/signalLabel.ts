import { getSignalStatus, type Quote } from "../data";
import { signedPercent, tradingDay } from "./priceFormat";

// What a Signal status means, for its tooltip and screen readers.
export function signalLabel(quote: Quote | null): string {
  const percent = quote?.changePercent;
  if (!quote || typeof percent !== "number" || !Number.isFinite(percent)) return "No recent price change yet";
  const day = `${tradingDay(quote.asOf)} close`;
  const size = `${Math.abs(percent).toFixed(2)}%`;
  switch (getSignalStatus(quote)) {
    case "up": return `Up ${size} from the previous close (${day})`;
    case "down": return `Down ${size} from the previous close (${day})`;
    default: return `About the same as the previous close: ${signedPercent(percent)} (${day})`;
  }
}
