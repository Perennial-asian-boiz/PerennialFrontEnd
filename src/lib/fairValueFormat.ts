// Decision 123: how the Price Breakdown words Perennial's fair value estimate. Agreed with the
// team: the words "buy", "sell", "undervalued" and "overvalued" never appear, and the wording
// says the range is an estimate from past filings, not a price target, because a large gap
// between the range and the market price is normal.
import type { FairValueMethod, FairValuePosition } from "../api/fairValue";

export const POSITION_BADGES: Record<FairValuePosition, string> = {
  below: "Price below estimate",
  in: "Within estimate",
  above: "Price above estimate",
};

// One plain-language line per reason the backend gives for having no range.
export const REASON_LINES: Record<string, string> = {
  not_valued: "Fair value not calculated yet",
  foreign_filer: "Files outside the US; we can't value its US shares yet",
  non_usd_reporting: "Reports in a currency other than US dollars; we can't value it yet",
  no_operating_cash_flow: "Its filings don't report operating cash flow, so there's nothing to value",
  no_capex: "Its filings don't report capital spending, so we can't work out its cash flow",
  no_shares: "Its filings don't report a share count, so we can't value a single share",
  insufficient_history: "Not enough years of filings yet to make an estimate",
  negative_free_cash_flow: "Not yet profitable, so there's no cash flow to value",
  negative_equity_value: "Its debts outweigh the value we estimate, so there's no value left per share",
  low_return_on_equity: "This bank earns too little on its equity for a book value estimate",
};

export const GENERAL_REASON_LINE = "We can't estimate a fair value for this company yet";

export function reasonLine(reason: string): string {
  return Object.hasOwn(REASON_LINES, reason) ? REASON_LINES[reason] : GENERAL_REASON_LINE;
}

// "Estimated fair value (DCF, as of FY 2025)", the year being the fiscal year end's.
export function fairValueLabel(method: FairValueMethod, asOf: string): string {
  return `Estimated fair value (${method === "book_value" ? "book value" : "DCF"}, as of FY ${asOf.slice(0, 4)})`;
}

// 0.095 → "9.5%", 0.1 → "10%", -0.2 → "−20%" (a real minus sign).
export function rate(value: number): string {
  const percent = Math.round(Math.abs(value) * 1000) / 10;
  return `${value < 0 && percent !== 0 ? "−" : ""}${percent}%`;
}

const ASSUMED_ZERO_NAMES: Record<string, string> = {
  cash: "Cash",
  debt: "Debt",
  stock_based_compensation: "Stock-based pay",
};

// "Cash wasn't reported and counts as 0".
export function assumedZeroLine(item: string): string {
  const name = Object.hasOwn(ASSUMED_ZERO_NAMES, item) ? ASSUMED_ZERO_NAMES[item]
    : item.replaceAll("_", " ").replace(/^./, (first) => first.toUpperCase());
  return `${name} wasn't reported and counts as 0.`;
}
