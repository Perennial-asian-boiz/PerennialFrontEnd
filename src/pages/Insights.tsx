import AppShell from "../components/AppShell";
import NewsEventCard from "../components/NewsEventCard";
import { useInsightsEvents } from "../components/useInsightsEvents";
import { useWatchlist } from "../components/watchlistStore";
import type { InsightsEventsState } from "../api/insightsEvents";
import { asOfText, formatDay } from "../lib/eventsFormat";
import { useNavigate } from "react-router-dom";
import { getSessionToken, isAuthApiConfigured, isRecoverySession } from "../api/auth";

const SUBTITLE = "This week's top news events about the companies Perennial follows.";

export default function Insights() {
  const { state, retry } = useInsightsEvents();
  const { isWatched, add, loading } = useWatchlist();
  const navigate = useNavigate();
  const addCompany = async (ticker: string) => {
    if (!isAuthApiConfigured() || !getSessionToken() || isRecoverySession()) {
      navigate("/login");
      throw new Error("Please sign in to save companies.");
    }
    await add(ticker);
  };
  return <AppShell title="Insights" subtitle={SUBTITLE}>
    <InsightsView state={state} onRetry={retry} isWatched={isWatched} onAddToWatchlist={addCompany} watchlistLoading={loading} />
  </AppShell>;
}

// S4-01: up to 5 events, ranked by how many outlets covered them, with the as-of time and the
// grouping rule version (AC4). Never filler: fewer events qualify, fewer are shown (AC5).
export function InsightsView({ state, onRetry, isWatched, onAddToWatchlist, watchlistLoading }: {
  state: InsightsEventsState;
  onRetry: () => void;
  isWatched?: (ticker: string) => boolean;
  onAddToWatchlist?: (ticker: string) => Promise<void>;
  watchlistLoading?: boolean;
}) {
  if (state.kind === "loading") {
    return <div className="events-loading" role="status" aria-label="Loading this week's events">
      {[0, 1, 2].map((row) => <div key={row} className="event-card"><span className="loading-bar" /><span className="loading-bar" /></div>)}
    </div>;
  }
  if (state.kind === "error") {
    return <div className="panel empty-state" role="alert">
      <h2>Events couldn't be loaded</h2>
      <p>Something went wrong reaching Perennial. Try again in a moment.</p>
      <button type="button" className="btn-primary" onClick={onRetry}>Retry</button>
    </div>;
  }
  if (state.kind === "unavailable") {
    return <div className="panel empty-state">
      <h2>No recent events</h2>
      <p>This week's news hasn't been grouped into events yet. Check back tomorrow.</p>
    </div>;
  }
  if (state.kind === "empty") {
    return <>
      <div className="panel empty-state">
        <h2>No major company events this week</h2>
        <p>An event needs at least 3 articles from 2 different outlets, and none reached that this week.</p>
      </div>
      <EventsFooter asOf={state.asOf} ruleVersion={state.ruleVersion} />
    </>;
  }
  return <>
    {state.stale && <div className="events-stale" role="status">
      Events last updated {formatDay(state.asOf)}. Newer news isn't included yet.
    </div>}
    <div className="events-list">
      {state.events.map((event) => <NewsEventCard key={event.rank} event={event} isWatched={isWatched} onAddToWatchlist={onAddToWatchlist} watchlistLoading={watchlistLoading} />)}
    </div>
    <EventsFooter asOf={state.asOf} ruleVersion={state.ruleVersion} />
  </>;
}

function EventsFooter({ asOf, ruleVersion }: { asOf: string; ruleVersion: string }) {
  return <p className="events-footer">
    {asOfText(asOf)} · Grouping rule {ruleVersion} · Ranked by the number of outlets covering each event
  </p>;
}
