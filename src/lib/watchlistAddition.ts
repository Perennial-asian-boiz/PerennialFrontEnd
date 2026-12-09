export type WatchlistAdditions = {
  saved: Set<string>;
  pending: Map<string, Promise<void>>;
};

/** Share in-flight adds across event cards, and mark saved only after success. */
export function addWatchlistTicker(
  ticker: string,
  state: WatchlistAdditions,
  saveRemote: ((ticker: string) => Promise<unknown>) | null,
  onSaved: (ticker: string) => void,
): Promise<void> {
  if (state.saved.has(ticker)) return Promise.resolve();
  const pending = state.pending.get(ticker);
  if (pending) return pending;
  const request = (async () => {
    if (saveRemote) await saveRemote(ticker);
    state.saved.add(ticker);
    onSaved(ticker);
  })().finally(() => state.pending.delete(ticker));
  state.pending.set(ticker, request);
  return request;
}
