import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { safeUrl, type NewsEvent } from "../api/insightsEvents";
import EventCompanyList from "./EventCompanyList";
import { articleMeta, countsText, dateRangeText } from "../lib/eventsFormat";

const notWatched = () => false;

// S4-01: one of the week's top company news events. The title is one of its articles'
// headlines, word for word (AC3); the tickers link to each company's page. Its articles open
// inline under the card, several cards can be open at once.
// S4-03: under the tickers, the companies its coverage is unfavourable for ("likely to be
// hurt"), each marked when it is on the user's watchlist.
export default function NewsEventCard({ event, defaultOpen = false, isWatched = notWatched }: {
  event: NewsEvent;
  defaultOpen?: boolean;
  isWatched?: (ticker: string) => boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const listId = useId();
  const titleUrl = safeUrl(event.title_url);
  return <article className="event-card" aria-labelledby={`${listId}-title`}>
    <div className="event-meta">
      <span className="event-pill">#{event.rank} Top event</span>
      <span>{dateRangeText(event.first_published_at, event.last_published_at)}</span>
      <span className="event-counts">{countsText(event.article_count, event.outlet_count)}</span>
    </div>
    <h2 className="event-title" id={`${listId}-title`}>
      {titleUrl
        ? <a href={titleUrl} target="_blank" rel="noopener noreferrer">{event.title}<span className="visually-hidden"> (opens in a new tab)</span></a>
        : event.title}
    </h2>
    <div className="event-companies" aria-label="Companies in this event">
      {event.symbols.map((symbol) => <Link key={symbol} className="event-ticker" to={`/company/${encodeURIComponent(symbol)}`}>{symbol}</Link>)}
    </div>
    <EventCompanyList direction="hurt" companies={event.companies} isWatched={isWatched} />
    <button type="button" className="event-toggle" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((value) => !value)}>
      {open ? "Hide articles" : `View all ${event.article_count} articles`}
    </button>
    {open && <ol className="event-articles" id={listId}>
      {event.articles.map((article, index) => {
        const url = safeUrl(article.url);
        return <li key={`${index}-${article.url}`}>
          {url
            ? <a className="event-article-headline" href={url} target="_blank" rel="noopener noreferrer">
              {article.headline} <span aria-hidden="true">↗</span><span className="visually-hidden"> (opens in a new tab)</span>
            </a>
            : <span className="event-article-headline">{article.headline}</span>}
          <span className="event-article-meta">{articleMeta(article.outlet, article.published_at)}</span>
        </li>;
      })}
    </ol>}
  </article>;
}
