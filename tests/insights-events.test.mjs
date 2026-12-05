// S4-01: the Insights events client (GET /v1/insights/events), its states, its text helpers,
// the event card and the page's states, rendered to static HTML. No new packages.
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { tsxLoader } from "./render-tsx.mjs";

const originalFetch = globalThis.fetch;
let loader, api, format, Card, View, render, createElement, MemoryRouter, calls, reply;

before(async () => {
  loader = await tsxLoader();
  api = await loader.load("src/api/insightsEvents.ts");
  format = await loader.load("src/lib/eventsFormat.ts");
  Card = (await loader.load("src/components/NewsEventCard.tsx")).default;
  ({ InsightsView: View } = await loader.load("src/pages/Insights.tsx"));
  ({ renderToStaticMarkup: render } = await import("react-dom/server"));
  ({ createElement } = await import("react"));
  ({ MemoryRouter } = await import("react-router-dom"));
});
after(() => loader.cleanup());

const article = (n, outlet, at) => ({
  headline: `Headline ${n}`, outlet, url: `https://finnhub.io/api/news?id=${n}`, published_at: at,
});
const CEO = {
  rank: 1, title: "Headline 2", title_url: "https://finnhub.io/api/news?id=2", symbols: ["NVDA"],
  article_count: 3, outlet_count: 3,
  first_published_at: "2026-12-01T09:00:00+00:00", last_published_at: "2026-12-02T14:00:00+00:00",
  articles: [
    article(1, "Reuters", "2026-12-01T09:00:00+00:00"),
    article(2, "Yahoo", "2026-12-01T11:00:00+00:00"),
    { ...article(3, "CNBC", "2026-12-02T14:00:00+00:00"), url: "javascript:alert(1)" },
  ],
};
const DEAL = {
  ...CEO, rank: 2, title: "AMD and Intel deal", title_url: "https://example.com/d", symbols: ["AMD", "INTC"],
  outlet_count: 2, first_published_at: "2026-12-03T09:00:00+00:00", last_published_at: "2026-12-03T10:00:00+00:00",
};
const OK = {
  api_version: "v1", status: "ok", reason: null, as_of: "2026-12-07T17:31:02+00:00", stale: false,
  rule_version: "events-v1", window_days: 7, limit: 5, events: [CEO, DEAL],
};

beforeEach(() => {
  calls = [];
  reply = () => Response.json(OK);
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return reply();
  };
});
afterEach(() => { globalThis.fetch = originalFetch; });

const text = (markup) => markup.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ").trim();
const inRouter = (element) => render(createElement(MemoryRouter, null, element));

// ── client ──

test("loadInsightsEvents requests the events route", async () => {
  const body = await api.loadInsightsEvents();
  assert.equal(calls[0].url, "http://test.invalid/v1/insights/events");
  assert.equal(body.events.length, 2);
});

test("loadInsightsEvents passes the abort signal through", async () => {
  const controller = new AbortController();
  globalThis.fetch = async (_url, { signal }) => {
    assert.equal(signal, controller.signal);
    return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  };
  const pending = api.loadInsightsEvents(controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
});

test("a non-2xx answer raises InsightsEventsApiError with its status and code", async () => {
  reply = () => Response.json({ code: "rate_limited" }, { status: 429 });
  await assert.rejects(api.loadInsightsEvents(), (error) =>
    error instanceof api.InsightsEventsApiError && error.status === 429 && error.code === "rate_limited");
});

test("malformed bodies are refused, never trimmed or filled in", async () => {
  const six = Array.from({ length: 6 }, (_, i) => ({ ...CEO, rank: i + 1 }));
  const broken = [
    { ...OK, events: six },
    { ...OK, events: [DEAL] }, // out of rank order
    { ...OK, events: [{ ...CEO, title: " " }] },
    { ...OK, events: [{ ...CEO, symbols: [] }] },
    { ...OK, events: [{ ...CEO, outlet_count: 4 }] },
    { ...OK, events: [{ ...CEO, article_count: 5 }] }, // counts disagree with its articles
    { ...OK, events: [{ ...CEO, first_published_at: "soon" }] },
    { ...OK, as_of: null },
    { ...OK, stale: "no" },
    { ...OK, status: "unavailable", reason: "expired" }, // unavailable with events
  ];
  for (const body of broken) {
    reply = () => Response.json(body);
    await assert.rejects(api.loadInsightsEvents(), api.InsightsEventsApiError, JSON.stringify(body).slice(0, 80));
  }
});

test("an unavailable body is accepted", async () => {
  reply = () => Response.json({ ...OK, status: "unavailable", reason: "no_run", as_of: null, events: [] });
  assert.equal((await api.loadInsightsEvents()).status, "unavailable");
});

test("only http(s) links are kept", () => {
  assert.equal(api.safeUrl("https://example.com/a"), "https://example.com/a");
  assert.equal(api.safeUrl("javascript:alert(1)"), null);
  assert.equal(api.safeUrl("not a url"), null);
});

// ── states ──

test("states: loading, error, unavailable, empty, events", () => {
  assert.deepEqual(api.insightsEventsState(null), { kind: "loading" });
  assert.deepEqual(api.insightsEventsState(null, new Error("x")), { kind: "error" });
  assert.deepEqual(api.insightsEventsState({ ...OK, status: "unavailable", reason: "expired", events: [] }),
    { kind: "unavailable" });
  assert.deepEqual(api.insightsEventsState({ ...OK, events: [] }),
    { kind: "empty", asOf: OK.as_of, ruleVersion: "events-v1" });
  const shown = api.insightsEventsState({ ...OK, stale: true });
  assert.equal(shown.kind, "events");
  assert.equal(shown.stale, true);
  assert.equal(shown.events.length, 2);
});

// ── text ──

test("date ranges, counts, as-of and article lines", () => {
  assert.equal(format.dateRangeText(CEO.first_published_at, CEO.last_published_at), "Dec 1 – Dec 2");
  assert.equal(format.dateRangeText(DEAL.first_published_at, DEAL.last_published_at), "Dec 3");
  assert.equal(format.countsText(9, 4), "9 articles from 4 outlets");
  assert.equal(format.countsText(1, 1), "1 article from 1 outlet");
  assert.equal(format.asOfText(OK.as_of), "Updated Dec 7, 5:31 PM UTC");
  assert.equal(format.articleMeta(" Reuters ", "2026-12-01T09:00:00+00:00"), "Reuters · Dec 1");
});

// ── card ──

test("the card shows the title, tickers, counts and date range (AC1)", () => {
  const html = inRouter(createElement(Card, { event: CEO }));
  const shown = text(html);
  assert.match(shown, /#1 Top event/);
  assert.match(shown, /Dec 1 – Dec 2/);
  assert.match(shown, /3 articles from 3 outlets/);
  assert.match(shown, /Headline 2/);
  assert.match(html, /href="\/company\/NVDA"/);
  assert.match(html, /href="https:\/\/finnhub.io\/api\/news\?id=2"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  // Articles start closed, behind a toggle that names how many there are.
  assert.match(html, /aria-expanded="false"/);
  assert.match(shown, /View all 3 articles/);
  assert.doesNotMatch(shown, /Headline 1/);
});

test("opened, the card lists every article with outlet and date, linking safely (AC3)", () => {
  const html = inRouter(createElement(Card, { event: CEO, defaultOpen: true }));
  const shown = text(html);
  assert.match(html, /aria-expanded="true"/);
  assert.match(shown, /Headline 1 ↗ \(opens in a new tab\) Reuters · Dec 1/);
  assert.match(shown, /Headline 2 ↗ \(opens in a new tab\) Yahoo · Dec 1/);
  assert.match(shown, /Headline 3 CNBC · Dec 2/); // not a link: unsafe URL
  assert.doesNotMatch(html, /javascript:/);
  assert.match(shown, /Hide articles/);
});

test("an event naming several companies links each ticker", () => {
  const html = inRouter(createElement(Card, { event: DEAL }));
  assert.match(html, /href="\/company\/AMD"/);
  assert.match(html, /href="\/company\/INTC"/);
});

// ── page ──

test("the page lists the events in rank order with the as-of time and rule version (AC1, AC4)", () => {
  const html = inRouter(createElement(View, { state: api.insightsEventsState(OK), onRetry() {} }));
  const shown = text(html);
  assert.ok(shown.indexOf("#1 Top event") < shown.indexOf("#2 Top event"));
  assert.match(shown, /Updated Dec 7, 5:31 PM UTC · Grouping rule events-v1/);
  assert.doesNotMatch(shown, /last updated/);
});

test("stale events show a notice above them (Q4)", () => {
  const html = inRouter(createElement(View, { state: api.insightsEventsState({ ...OK, stale: true }), onRetry() {} }));
  assert.match(text(html), /Events last updated Dec 7. Newer news isn't included yet./);
  assert.match(html, /role="status"/);
});

test("a week with no event says so, without inventing any (AC5)", () => {
  const html = inRouter(createElement(View, { state: api.insightsEventsState({ ...OK, events: [] }), onRetry() {} }));
  const shown = text(html);
  assert.match(shown, /No major company events this week/);
  assert.match(shown, /at least 3 articles from 2 different outlets/);
  assert.match(shown, /Grouping rule events-v1/);
  assert.doesNotMatch(shown, /Top event/);
});

test("no run, or one over 7 days old, is an informative empty state (AC5)", () => {
  const state = api.insightsEventsState({ ...OK, status: "unavailable", reason: "no_run", as_of: null, events: [] });
  const shown = text(inRouter(createElement(View, { state, onRetry() {} })));
  assert.match(shown, /No recent events/);
  assert.doesNotMatch(shown, /Top event/);
});

test("an unreachable API shows an error with a Retry (AC5)", () => {
  let retried = 0;
  const element = createElement(View, { state: { kind: "error" }, onRetry() { retried += 1; } });
  const html = inRouter(element);
  assert.match(html, /role="alert"/);
  assert.match(text(html), /Events couldn't be loaded/);
  assert.match(text(html), /Retry/);
  assert.equal(element.props.onRetry(), undefined);
  assert.equal(retried, 1);
});

test("loading shows placeholders, not events", () => {
  const html = inRouter(createElement(View, { state: { kind: "loading" }, onRetry() {} }));
  assert.match(html, /aria-label="Loading this week&#x27;s events"/);
  assert.doesNotMatch(text(html), /Top event/);
});
