import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { safeUrl, type NewsEvent } from "../api/insightsEvents";
import EventCompanyList from "./EventCompanyList";
import { articleMeta, countsText, dateRangeText, shortDescription, sourcesText } from "../lib/eventsFormat";

const notWatched = () => false;

// S4-01: one of the week's top company news events, laid out like the Figma Insight frame
// (design C). The title is one of its articles' headlines, word for word (AC3), and the short
// description under it is that article's own summary (decision 125), never generated text.
// The tickers link to each company's page. Its articles, each with its own summary, open
// inline under the card; several cards can be open at once.
// S4-02 / S4-03: "How this affects companies" shows, side by side, the companies its coverage
// is favourable for ("likely to benefit") and unfavourable for ("likely to be hurt"), each
// marked when it is on the user's watchlist.
export default function NewsEventCard({ event, defaultOpen = false, isWatched = notWatched }: {
  event: NewsEvent;
  defaultOpen?: boolean;
  isWatched?: (ticker: string) => boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const listId = useId();
  const titleUrl = safeUrl(event.title_url);
  const description = shortDescription(event.description, event.title);
  const impact = event.companies?.status === "ok";
  return <article className="event-card" aria-labelledby={`${listId}-title`}>
    <div className="event-meta">
      <span className="event-pill"><span className="event-pill-dot" aria-hidden="true" />#{event.rank} Top event</span>
      <span>{dateRangeText(event.first_published_at, event.last_published_at)}</span>
      <span aria-hidden="true">·</span>
      <span className="event-counts">{countsText(event.article_count, event.outlet_count)}</span>
    </div>
    <h2 className="event-title" id={`${listId}-title`}>
      {titleUrl
        ? <a href={titleUrl} target="_blank" rel="noopener noreferrer">{event.title}<span className="visually-hidden"> (opens in a new tab)</span></a>
        : event.title}
    </h2>
    {description && <p className="event-description">{description}</p>}
    <div className="event-companies" aria-label="Companies in this event">
      {event.symbols.map((symbol) => <Link key={symbol} className="event-ticker" to={`/company/${encodeURIComponent(symbol)}`}>{symbol}</Link>)}
    </div>
    <button type="button" className="event-toggle" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((value) => !value)}>
      {open ? "Hide articles" : `View all ${event.article_count} articles`}
    </button>
    {open && <ol className="event-articles" id={listId}>
      {event.articles.map((article, index) => {
        const url = safeUrl(article.url);
        const summary = shortDescription(article.summary, article.headline);
        return <li key={`${index}-${article.url}`}>
          {url
            ? <a className="event-article-headline" href={url} target="_blank" rel="noopener noreferrer">
              {article.headline} <span aria-hidden="true">↗</span><span className="visually-hidden"> (opens in a new tab)</span>
            </a>
            : <span className="event-article-headline">{article.headline}</span>}
          {summary && <span className="event-article-summary">{summary}</span>}
          <span className="event-article-meta">{articleMeta(article.outlet, article.published_at)}</span>
        </li>;
      })}
    </ol>}
    {impact && <section className="event-affects" aria-labelledby={`${listId}-affects`}>
      <div className="event-affects-head">
        <h3 id={`${listId}-affects`}>How this affects companies</h3>
        <p className="event-affects-legend"><span className="benefit">Likely to benefit</span><span className="hurt">Likely to be hurt</span></p>
      </div>
      <div className="event-affects-columns">
        <EventCompanyList direction="benefit" companies={event.companies} isWatched={isWatched} />
        <EventCompanyList direction="hurt" companies={event.companies} isWatched={isWatched} />
      </div>
      <p className="event-impact-note">Based on how this event's articles read for each company. It isn't a forecast or financial advice.</p>
    </section>}
    <p className="event-sources">Sources: {sourcesText(event.articles.map((article) => article.outlet))}</p>
  </article>;
}
