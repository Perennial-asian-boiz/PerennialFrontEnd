import type { EventCompanies } from "../api/insightsEvents";

export type EventWatchlistResult = { added: string[]; failed: string[] };

/** Only companies in this event's benefit/hurt lists, once per ticker. */
export function eventWatchlistTickers(companies: EventCompanies | undefined): string[] {
  if (companies?.status !== "ok") return [];
  return [...new Set([...companies.benefit, ...companies.hurt].map(({ ticker }) => ticker))];
}

/** Successful adds stay saved; a retry skips them and any existing watchlist items. */
export async function addEventToWatchlist(
  tickers: readonly string[],
  isWatched: (ticker: string) => boolean,
  add: (ticker: string) => Promise<void>,
): Promise<EventWatchlistResult> {
  const result: EventWatchlistResult = { added: [], failed: [] };
  for (const ticker of new Set(tickers)) {
    if (isWatched(ticker)) continue;
    try {
      await add(ticker);
      result.added.push(ticker);
    } catch {
      result.failed.push(ticker);
    }
  }
  return result;
}
