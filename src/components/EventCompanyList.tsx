import { useId } from "react";
import { Link } from "react-router-dom";
import type { EventCompanies, EventDirection } from "../api/insightsEvents";
import { coverageText } from "../lib/eventsFormat";

const HEADINGS: Record<EventDirection, string> = {
  hurt: "Companies likely to be hurt",
  benefit: "Companies likely to benefit",
};

// S4-03 (and S4-02's "benefit" list): the companies an event names whose coverage in the
// event's own articles is unfavourable, with ticker and name (AC1), each marked when it is on
// the user's watchlist (AC2). No company qualifying shows "No companies identified" (AC4).
// Nothing is shown for an event the backend hasn't worked this out for.
export default function EventCompanyList({ direction, companies, isWatched }: {
  direction: EventDirection;
  companies: EventCompanies | undefined;
  isWatched: (ticker: string) => boolean;
}) {
  const headingId = useId();
  if (!companies || companies.status !== "ok") return null;
  const listed = companies[direction];
  return <section className={`event-impact ${direction}`} aria-labelledby={headingId}>
    <h3 id={headingId}>{HEADINGS[direction]}</h3>
    {listed.length === 0
      ? <p className="event-impact-empty">No companies identified</p>
      : <>
        <ul className="event-impact-list">
          {listed.map((company) => <li key={company.ticker}>
            <Link className="event-impact-company" to={`/company/${encodeURIComponent(company.ticker)}`}>
              <strong>{company.ticker}</strong>
              <span>{company.name ?? "Name not available"}</span>
            </Link>
            <span className="event-impact-reason">{coverageText(direction, company.articles, company.score)}</span>
            {isWatched(company.ticker) && <span className="event-impact-watched">On watchlist</span>}
          </li>)}
        </ul>
        <p className="event-impact-note">Based on how this event's articles read for each company. It isn't a forecast or financial advice.</p>
      </>}
  </section>;
}
