import { getSignalStatus, type Quote } from "../data";
import { signalLabel } from "../lib/signalLabel";
import "./SignalCell.css";

const ICONS = {
  up: <><path d="M12 19V5" /><path d="m5.5 11.5 6.5-6.5 6.5 6.5" /></>,
  down: <><path d="M12 5v14" /><path d="m18.5 12.5-6.5 6.5-6.5-6.5" /></>,
  neutral: <path d="M3 12h18" />,
};

// Market Health and Watchlist's Signal status cell: an up, down or neutral icon from the daily
// price change. undefined means the prices are still loading.
export default function SignalCell({ quote }: { quote: Quote | null | undefined }) {
  if (quote === undefined) return <span className="loading-bar loading-metric" aria-label="Loading signal" />;
  const signal = getSignalStatus(quote);
  const label = signalLabel(quote);
  return <span className={`signal-icon signal-${signal}`} role="img" aria-label={label} title={label} data-signal={signal}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[signal]}</svg>
  </span>;
}
