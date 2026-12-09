import { safeUrl, type InsightsEventsState, type NewsEvent } from "../api/insightsEvents";
import type { ScoreBand } from "./scoreFormat";

// Event exposure (backend rule exposure-v1, decision 127): the mean of the company's
// averages over the Insights events that list it as hurt or benefiting. The score serves it
// on 0-100 as (mean + 1) x 50, so 40 is -0.2 and 60 is +0.2.
//
// The bar shows how STRONG the exposure is and its colour shows which WAY: a strongly
// negative company gets a long red bar, not an empty one (an empty bar reads as "nothing").

export type ExposureDirection = "negative" | "neutral" | "positive";

export const NEGATIVE_AT = -0.2; // as Insights' "hurt" list: -0.2 or below
export const POSITIVE_AT = 0.2; // as Insights' "benefit" list: 0.2 or above
// A neutral exposure still shows a sliver, so it doesn't look like "Unavailable".
export const MIN_FILL = 5;

const LABELS: Record<ExposureDirection, string> = {
  negative: "Negative",
  neutral: "Neutral",
  positive: "Positive",
};

// Red, amber and green, as the score card's Low, Mix and Strong bands.
const BANDS: Record<ExposureDirection, ScoreBand> = {
  negative: "low",
  neutral: "mixed",
  positive: "strong",
};

// The served 0-100 value back on -1..+1, to 0.001 (the value is stored to 0.1).
export function exposureMean(value: number): number {
  return Math.round((value / 50 - 1) * 1000) / 1000;
}

// Compared on the 0-100 value, which is exact to 0.1, so 40.0 is exactly -0.2.
export function exposureDirection(value: number): ExposureDirection {
  const shown = Number(value.toFixed(1));
  if (shown <= 40) return "negative";
  if (shown >= 60) return "positive";
  return "neutral";
}

export function exposureBand(value: number): ScoreBand {
  return BANDS[exposureDirection(value)];
}

// How much of the bar to fill: |mean| x 100 percent, at least MIN_FILL.
export function exposureFill(value: number): number {
  const strength = Math.abs(exposureMean(value)) * 100;
  return Math.min(100, Math.max(MIN_FILL, Math.round(strength * 10) / 10));
}

// "Negative (-0.70)", "Neutral (+0.05)", "Positive (+0.45)".
export function exposureLabel(value: number): string {
  const mean = exposureMean(value);
  const signed = `${mean > 0 ? "+" : mean < 0 ? "−" : ""}${Math.abs(mean).toFixed(2)}`;
  return `${LABELS[exposureDirection(value)]} (${signed})`;
}

export type ExposureEvent = {
  rank: number;
  title: string;
  url: string | null; // null for a link that isn't http(s)
  side: "hurt" | "benefit";
  score: number;
};

// The shown events that list this company, top first, with its average on each.
export function eventsBehind(symbol: string, events: NewsEvent[]): ExposureEvent[] {
  const ticker = symbol.toUpperCase();
  const found: ExposureEvent[] = [];
  for (const event of events) {
    const companies = event.companies;
    if (!companies || companies.status !== "ok") continue;
    const hurt = companies.hurt.find((c) => c.ticker.toUpperCase() === ticker);
    const benefit = companies.benefit.find((c) => c.ticker.toUpperCase() === ticker);
    const listed = hurt ?? benefit;
    if (!listed) continue;
    found.push({ rank: event.rank, title: event.title, url: safeUrl(event.title_url), side: hurt ? "hurt" : "benefit", score: listed.score });
  }
  return found.sort((a, b) => a.rank - b.rank);
}

// The UTC date of an ISO time, e.g. "2026-12-07".
function utcDate(value: string): string | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export type ExposureEventsView =
  | { kind: "loading" }
  | { kind: "unavailable" } // Insights couldn't be loaded, or has no current events
  | { kind: "refreshed" } // Insights has newer events than the ones this score used
  | { kind: "events"; events: ExposureEvent[] };

// The events behind the score's exposure, from the Insights events the page loaded. They
// are listed only when Insights still shows the batch the score used (same build date),
// so the list never explains the number with events it didn't use.
export function exposureEventsView(symbol: string, inputAsOf: string | null, state: InsightsEventsState): ExposureEventsView {
  if (state.kind === "loading") return { kind: "loading" };
  if (state.kind !== "events" && state.kind !== "empty") return { kind: "unavailable" };
  if (!inputAsOf || utcDate(state.asOf) !== inputAsOf) return { kind: "refreshed" };
  if (state.kind === "empty") return { kind: "events", events: [] };
  return { kind: "events", events: eventsBehind(symbol, state.events) };
}
