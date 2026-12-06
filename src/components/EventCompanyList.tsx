import { useId } from "react";
import { Link } from "react-router-dom";
import type { EventCompanies, EventDirection } from "../api/insightsEvents";
import { coverageText } from "../lib/eventsFormat";

const HEADINGS: Record<EventDirection, string> = {
  hurt: "Likely to be hurt",
  benefit: "Likely to benefit",
};

const plural = (count: number) => `${count} ${count === 1 ? "company" : "companies"}`;

// S4-03 (hurt) and S4-02 (benefit): the companies an event names whose coverage in the
// event's own articles is unfavourable or favourable, with ticker and name (AC1), each marked
// when it is on the user's watchlist (AC2). No company qualifying shows "No companies
// identified" (AC4). Nothing is shown for an event the backend hasn't worked this out for.
// Drawn as one of the two columns under "How this affects companies" (Figma Insight frame).
export default function EventCompanyList({ direction, companies, isWatched }: {
  direction: EventDirection;
  companies: EventCompanies | undefined;
  isWatched: (ticker: string) => boolean;
}) {
  const headingId = useId();
  if (!companies || companies.status !== "ok") return null;
  const listed = companies[direction];
  return <section className={`event-impact ${direction}`} aria-labelledby={headingId}>
    <div className="event-impact-head">
      <h4 id={headingId}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          {direction === "benefit"
            ? <><path d="M3 17l6-6 4 4 8-8" /><path d="M14 7h7v7" /></>
            : <><path d="M3 7l6 6 4-4 8 8" /><path d="M14 17h7v-7" /></>}
        </svg>
        {HEADINGS[direction]}
      </h4>
      <span className="event-impact-count">{plural(listed.length)}</span>
    </div>
    {listed.length === 0
      ? <p className="event-impact-empty">No companies identified</p>
      : <ul className="event-impact-list">
        {listed.map((company) => <li key={company.ticker}>
          <Link className="event-impact-company" to={`/company/${encodeURIComponent(company.ticker)}`}>
            <strong>{company.ticker}</strong>
            <span>{company.name ?? "Name not available"}</span>
          </Link>
          {isWatched(company.ticker) && <span className="event-impact-watched">On watchlist</span>}
          <span className="event-impact-reason">{coverageText(direction, company.articles, company.score)}</span>
        </li>)}
      </ul>}
  </section>;
}
