// S4-03: the companies an event is likely to hurt. The client's checks on each event's
// `companies`, the reason text, and the list in the event card, rendered to static HTML.
// Synthetic tickers and numbers only.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { tsxLoader } from "./render-tsx.mjs";

let loader, api, format, List, Card, View, render, createElement, MemoryRouter;

before(async () => {
  loader = await tsxLoader();
  api = await loader.load("src/api/insightsEvents.ts");
  format = await loader.load("src/lib/eventsFormat.ts");
  List = (await loader.load("src/components/EventCompanyList.tsx")).default;
  Card = (await loader.load("src/components/NewsEventCard.tsx")).default;
  ({ InsightsView: View } = await loader.load("src/pages/Insights.tsx"));
  ({ renderToStaticMarkup: render } = await import("react-dom/server"));
  ({ createElement } = await import("react"));
  ({ MemoryRouter } = await import("react-router-dom"));
});
after(() => loader.cleanup());

const article = (n) => ({ headline: `Headline ${n}`, outlet: n % 2 ? "Reuters" : "Yahoo", url: `https://example.invalid/${n}`, published_at: "2026-12-01T09:00:00+00:00" });
const SLIP = { ticker: "ZZSLP", name: "Synthetic Slip Inc", articles: 2, score: -0.6 };
const DROP = { ticker: "ZZDRP", name: null, articles: 1, score: -0.25 };
const GAIN = { ticker: "ZZGAN", name: "Synthetic Gain Corp", articles: 3, score: 0.58 };
const COMPANIES = { status: "ok", hurt: [SLIP, DROP], benefit: [GAIN] };
const EVENT = {
  rank: 1, title: "Headline 1", title_url: "https://example.invalid/1", symbols: ["ZZDRP", "ZZGAN", "ZZMID", "ZZSLP"],
  article_count: 3, outlet_count: 2,
  first_published_at: "2026-12-01T09:00:00+00:00", last_published_at: "2026-12-01T09:00:00+00:00",
  articles: [article(1), article(2), article(3)], companies: COMPANIES,
};
const body = (event) => ({
  api_version: "v1", status: "ok", reason: null, as_of: "2026-12-07T17:31:02+00:00", stale: false,
  rule_version: "events-v1", window_days: 7, limit: 5, favourable_at: 0.2, unfavourable_at: -0.2, events: [event],
});
const withCompanies = (companies) => body({ ...EVENT, companies });

const text = (markup) => markup.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ").trim();
const inRouter = (element) => render(createElement(MemoryRouter, null, element));
const list = (companies, { direction = "hurt", watched = [] } = {}) => inRouter(
  createElement(List, { direction, companies, isWatched: (ticker) => watched.includes(ticker) }));

// ── client ──

test("a body whose events carry companies is accepted, and one without them still is", () => {
  assert.equal(api.isInsightsEventsResponse(body(EVENT)), true);
  const { companies: _dropped, ...older } = EVENT;
  assert.equal(api.isInsightsEventsResponse(body(older)), true);
  assert.equal(api.isInsightsEventsResponse(withCompanies({ status: "not_calculated", hurt: [], benefit: [] })), true);
});

test("AC 3: a company on both lists, or listed twice, is refused", () => {
  assert.equal(api.isInsightsEventsResponse(withCompanies({ ...COMPANIES, benefit: [GAIN, { ...SLIP, score: 0.4 }] })), false);
  assert.equal(api.isInsightsEventsResponse(withCompanies({ ...COMPANIES, hurt: [SLIP, SLIP] })), false);
});

test("malformed companies are refused, never repaired", () => {
  for (const companies of [
    null, [], { status: "ok", hurt: [SLIP] }, { ...COMPANIES, status: "maybe" },
    { status: "not_calculated", hurt: [SLIP], benefit: [] },
    { ...COMPANIES, hurt: [{ ...SLIP, ticker: "ZZOTHER" }] }, // not a company the event names
    { ...COMPANIES, hurt: [{ ...SLIP, score: 0.3 }] }, // favourable coverage on the hurt list
    { ...COMPANIES, benefit: [{ ...GAIN, score: -0.3 }] },
    { ...COMPANIES, hurt: [{ ...SLIP, articles: 0 }] },
    { ...COMPANIES, hurt: [{ ...SLIP, articles: 4 }] }, // more than the event has
    { ...COMPANIES, hurt: [{ ...SLIP, score: "-0.6" }] },
    { ...COMPANIES, hurt: [{ ...SLIP, score: -1.5 }] },
    { ...COMPANIES, hurt: [{ ...SLIP, name: 5 }] },
  ]) {
    assert.equal(api.isInsightsEventsResponse(withCompanies(companies)), false, JSON.stringify(companies));
  }
});

// ── text ──

test("coverageText says how many articles and the average, with a real minus sign", () => {
  assert.equal(format.coverageText("hurt", 2, -0.6), "Unfavourable coverage in 2 of this event's articles (−0.60)");
  assert.equal(format.coverageText("benefit", 6, 0.58), "Favourable coverage in 6 of this event's articles (+0.58)");
});

// ── the list ──

test("AC 1: each hurt company is listed with ticker, name and its coverage, linking to its page", () => {
  const markup = list(COMPANIES);
  const shown = text(markup);
  assert.match(shown, /Likely to be hurt 2 companies/);
  assert.match(shown, /ZZSLP Synthetic Slip Inc Unfavourable coverage in 2 of this event's articles \(−0\.60\)/);
  assert.match(shown, /ZZDRP Name not available Unfavourable coverage in 1 of this event's articles \(−0\.25\)/);
  assert.equal((markup.match(/<li>/g) ?? []).length, 2);
  assert.match(markup, /href="\/company\/ZZSLP"/);
  assert.doesNotMatch(shown, /ZZGAN|ZZMID/);
});

test("AC 2: only a row on the user's watchlist is marked On watchlist", () => {
  const rows = list(COMPANIES, { watched: ["ZZDRP", "ZZGAN"] }).split("<li>").slice(1);
  assert.doesNotMatch(rows[0], /On watchlist/);
  assert.match(rows[1], /On watchlist/);
  assert.doesNotMatch(list(COMPANIES), /On watchlist/);
});

test("AC 3: the hurt and benefit lists of an event share no company", () => {
  const tickers = (direction) => [...list(COMPANIES, { direction }).matchAll(/<strong>([A-Z]+)<\/strong>/g)].map((m) => m[1]);
  assert.deepEqual(tickers("hurt"), ["ZZSLP", "ZZDRP"]);
  assert.deepEqual(tickers("benefit"), ["ZZGAN"]);
});

test("AC 4: no company qualifying shows No companies identified and no list", () => {
  const markup = list({ status: "ok", hurt: [], benefit: [GAIN] });
  assert.match(text(markup), /Likely to be hurt 0 companies No companies identified/);
  assert.doesNotMatch(markup, /<li>|<ul/);
});

test("an event with no calculation shows no section at all", () => {
  assert.equal(list(undefined), "");
  assert.equal(list({ status: "not_calculated", hurt: [], benefit: [] }), "");
});

test("the event card shows benefit and hurt side by side with the watchlist mark, and the page passes it through", () => {
  const card = inRouter(createElement(Card, { event: EVENT, isWatched: (ticker) => ticker === "ZZSLP" }));
  assert.match(text(card), /How this affects companies .*Likely to benefit 1 company ZZGAN Synthetic Gain Corp .*Likely to be hurt 2 companies ZZSLP Synthetic Slip Inc On watchlist .* ZZDRP/);
  assert.doesNotMatch(text(card), /ZZMID Name|ZZMID Synthetic/);
  const { companies: _none, ...older } = EVENT;
  assert.doesNotMatch(inRouter(createElement(Card, { event: older })), /How this affects companies/);
  assert.doesNotMatch(inRouter(createElement(Card, { event: { ...EVENT, companies: { status: "not_calculated", hurt: [], benefit: [] } } })), /How this affects companies/);
  const state = api.insightsEventsState(body(EVENT));
  const page = inRouter(createElement(View, { state, onRetry() {}, isWatched: (ticker) => ticker === "ZZDRP" }));
  assert.equal((page.match(/On watchlist/g) ?? []).length, 1);
  assert.doesNotMatch(inRouter(createElement(View, { state, onRetry() {} })), /On watchlist/);
});

test("the list never says buy, sell, will or guaranteed", () => {
  for (const companies of [COMPANIES, { status: "ok", hurt: [], benefit: [] }]) {
    assert.doesNotMatch(text(list(companies)), /\b(buy|sell|will|guarantee[ds]?)\b/i);
  }
});

// ── design C: descriptions and sources ──

test("the description is the title article's summary, shown as written, and each article shows its own", () => {
  const event = {
    ...EVENT,
    description: "Synthetic Slip cut its outlook  after a weak quarter.",
    articles: [{ ...article(1), summary: "Synthetic Slip cut its outlook after a weak quarter." },
      { ...article(2), summary: "Headline 2" }, { ...article(3), summary: null }],
  };
  assert.equal(api.isInsightsEventsResponse(body(event)), true);
  const markup = inRouter(createElement(Card, { event, defaultOpen: true }));
  assert.match(markup, /<p class="event-description">Synthetic Slip cut its outlook after a weak quarter\.<\/p>/);
  assert.equal((markup.match(/event-article-summary/g) ?? []).length, 1); // a repeated headline or none shows nothing
  assert.doesNotMatch(inRouter(createElement(Card, { event: EVENT })), /event-description/);
});

test("a description or summary that isn't text is refused", () => {
  assert.equal(api.isInsightsEventsResponse(body({ ...EVENT, description: 5 })), false);
  assert.equal(api.isInsightsEventsResponse(body({ ...EVENT, articles: [{ ...article(1), summary: [] }, article(2), article(3)] })), false);
  assert.equal(api.isInsightsEventsResponse(body({ ...EVENT, description: null })), true);
});

test("shortDescription drops blanks and repeated headlines; sourcesText lists distinct outlets", () => {
  assert.equal(format.shortDescription("  ", "A"), null);
  assert.equal(format.shortDescription("Nvidia Beats!", "nvidia beats"), null);
  assert.equal(format.shortDescription("More  detail\nhere", "Nvidia beats"), "More detail here");
  assert.equal(format.sourcesText(["Reuters", "Yahoo", "reuters", "CNBC", " ", "MarketWatch", "Benzinga"]), "Reuters, Yahoo, CNBC +2");
  assert.equal(format.sourcesText(["Reuters"]), "Reuters");
  assert.match(text(inRouter(createElement(Card, { event: EVENT }))), /Sources: Reuters, Yahoo$/);
});
