import type { InsightsEventsState } from "../api/insightsEvents";
import type { Score, ScoreState } from "../api/score";
import { exposureBand, exposureEventsView, exposureFill, exposureLabel } from "../lib/eventExposure";
import { breakdownRows, contributionTotal, type BreakdownRow } from "../lib/scoreBreakdown";
import { SCORE_BANDS, scoreBand, scoreStamp } from "../lib/scoreFormat";

// S2-02: how the Confidence Score is built, one bar per component (FE-3), with the
// loading, not-found and error states (FE-5), laid out as the Figma "Score Breakdown"
// card. Each factor shows its band and value; tapping it, as the Figma subtitle says, shows
// its weight and contribution (AC1) and its input as-of and version when stored (AC3). A
// missing one reads "Unavailable" (AC4); the footer adds the contributions up (AC2). The
// page loads the score once (useScore) and passes its state here and to the score card.
// Event exposure (decision 127) has its own bar: filled by strength, coloured by direction,
// and on tap the Insights events behind it (from `events`, the page's Insights request).

const percent = (weight: number) => `${(weight * 100).toFixed(2)}%`;

// Rendered only when there are factors to draw: while loading, for an unavailable score
// and on errors the score card above already says so, so this card stays out of the way.
type Props = { state: ScoreState; symbol?: string; events?: InsightsEventsState };

export default function ScoreBreakdown({ state, symbol = "", events = { kind: "loading" } }: Props) {
  const rows = state.kind === "scored" ? breakdownRows(state.score) : [];
  if (state.kind !== "scored" || rows.length === 0) return null;
  const active = rows.filter((row) => row.note === null).length;
  return <section className="panel breakdown-card" aria-labelledby="score-breakdown-heading">
    <div className="card-header">
      <div>
        <h2 id="score-breakdown-heading" className="card-title">Score Breakdown</h2>
        <p className="card-subtitle">Tap any factor to inspect fundamental quantitative weights</p>
      </div>
      <span className="factor-badge">Factors ({active} Active)</span>
    </div>
    <Factors score={state.score} rows={rows} symbol={symbol} events={events} />
  </section>;
}

function Factors({ score, rows, symbol, events }: { score: Score; rows: BreakdownRow[]; symbol: string; events: InsightsEventsState }) {
  const total = contributionTotal(score);
  return <>
    <ul className="factor-list">
      {rows.map((row) => <li key={row.name}>{row.note !== null ? <MissingFactor row={row} />
        : row.name === "event_exposure" ? <ExposureFactor row={row} symbol={symbol} events={events} />
        : <Factor row={row} />}</li>)}
    </ul>
    {total && score.value !== null && <div className="factor-footer">
      <p className={total.consistent ? undefined : "auth-error"}>
        Contributions add up to {total.total.toFixed(2)} · {total.consistent
          ? `Score ${score.value.toFixed(1)} (contributions are rounded to 0.01)`
          : `Doesn't match the score of ${score.value.toFixed(1)}`}
      </p>
      <p>{scoreStamp(score)}</p>
    </div>}
  </>;
}

function FactorDetails({ row }: { row: BreakdownRow }) {
  return <dl className="factor-details">
    <dt>Weight</dt><dd>{percent(row.weight)} <span className="factor-nominal">(nominal {percent(row.nominalWeight)})</span></dd>
    <dt>Contribution</dt><dd>{row.contribution.toFixed(2)} points</dd>
    {row.inputAsOf && <><dt>Input as of</dt><dd>{row.inputAsOf}</dd></>}
    {row.version && <><dt>Version</dt><dd>{row.version}</dd></>}
  </dl>;
}

function ExposureFactor({ row, symbol, events }: { row: BreakdownRow; symbol: string; events: InsightsEventsState }) {
  const value = row.value ?? 50;
  const view = exposureEventsView(symbol, row.inputAsOf, events);
  return <details className={`factor exposure-factor confidence-band-${exposureBand(value)}`}>
    <summary>
      <span className="factor-top">
        <span className="factor-name">{row.label}</span>
        <span className="factor-pill"><span>{exposureLabel(value)}</span></span>
      </span>
      <span className="factor-bar" aria-hidden="true"><span style={{ width: `${exposureFill(value)}%` }} /></span>
    </summary>
    <div className="exposure-events">
      <p className="exposure-events-title">Events behind it</p>
      {view.kind === "loading" ? <p className="exposure-events-note" role="status">Loading this week's events…</p>
        : view.kind === "unavailable" ? <p className="exposure-events-note">This week's events couldn't be loaded.</p>
        : view.kind === "refreshed" ? <p className="exposure-events-note">Insights has newer events than this score used. They'll count after the next score update.</p>
        : view.events.length === 0 ? <p className="exposure-events-note">None of this week's events list this company any more.</p>
        : <ul className="exposure-event-list">
          {view.events.map((event) => <li key={event.rank}>
            {event.url ? <a href={event.url} target="_blank" rel="noreferrer">{event.title}</a> : <span>{event.title}</span>}
            <span className={`exposure-event-side exposure-event-${event.side}`}>
              {event.side === "hurt" ? "Hurt" : "Benefit"} ({event.score > 0 ? "+" : event.score < 0 ? "−" : ""}{Math.abs(event.score).toFixed(2)})
            </span>
          </li>)}
        </ul>}
    </div>
    <FactorDetails row={row} />
  </details>;
}

function Factor({ row }: { row: BreakdownRow }) {
  const value = row.value ?? 0;
  const band = scoreBand(value);
  const label = SCORE_BANDS.find((entry) => entry.band === band)?.label;
  return <details className={`factor confidence-band-${band}`}>
    <summary>
      <span className="factor-top">
        <span className="factor-name">{row.label}</span>
        <span className="factor-pill"><span>{label} ({value.toFixed(1)})</span></span>
      </span>
      <span className="factor-bar" aria-hidden="true"><span style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }} /></span>
    </summary>
    <FactorDetails row={row} />
  </details>;
}

function MissingFactor({ row }: { row: BreakdownRow }) {
  return <div className="factor confidence-band-none">
    <span className="factor-top">
      <span className="factor-name">{row.label}</span>
      <span className="factor-pill"><span>Unavailable</span></span>
    </span>
    <span className="factor-bar" aria-hidden="true" />
    <span className="factor-note" title={`Nominal weight ${percent(row.nominalWeight)}`}>{row.note}</span>
  </div>;
}
