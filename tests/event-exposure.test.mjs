// Event exposure on the Company page's Score Breakdown (decision 127, exposure-v1): the bar
// fills by strength |mean| (at least 5%) and is coloured by direction (red at -0.2 or below,
// amber in between, green at +0.2 or above); on tap it lists the Insights events behind it,
// then the usual weight, contribution, as-of and version. Rendered with react-dom/server.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { tsxLoader } from "./render-tsx.mjs";

let loader, lib, scoreApi, eventsApi, ScoreBreakdown, render, createElement;

before(async () => {
  loader = await tsxLoader();
  lib = await loader.load("src/lib/eventExposure.ts");
  scoreApi = await loader.load("src/api/score.ts");
  eventsApi = await loader.load("src/api/insightsEvents.ts");
  ScoreBreakdown = (await loader.load("src/components/ScoreBreakdown.tsx")).default;
  ({ renderToStaticMarkup: render } = await import("react-dom/server"));
  ({ createElement } = await import("react"));
});
after(() => loader.cleanup());

const visibleText = (html) => html.replace(/<[^>]+>/g, "");

// ── the bar ──

test("the mean is read back from the served 0-100 value", () => {
  assert.equal(lib.exposureMean(10), -0.8);
  assert.equal(lib.exposureMean(57.5), 0.15);
  assert.equal(lib.exposureMean(50), 0);
  assert.equal(lib.exposureMean(100), 1);
});

test("the colour follows Insights' cut-offs: -0.2 or below red, +0.2 or above green", () => {
  const cases = [[0, "negative"], [39.9, "negative"], [40, "negative"], [40.1, "neutral"], [50, "neutral"],
    [59.9, "neutral"], [60, "positive"], [100, "positive"]];
  for (const [value, direction] of cases) assert.equal(lib.exposureDirection(value), direction, String(value));
  assert.equal(lib.exposureBand(10), "low");
  assert.equal(lib.exposureBand(50), "mixed");
  assert.equal(lib.exposureBand(80), "strong");
});

test("the fill is the strength, so strong negative exposure is a long bar, not an empty one", () => {
  assert.equal(lib.exposureFill(15), 70); // -0.7
  assert.equal(lib.exposureFill(85), 70); // +0.7
  assert.equal(lib.exposureFill(0), 100); // -1
  assert.equal(lib.exposureFill(72.5), 45); // +0.45
});

test("a neutral exposure keeps a 5% sliver so it doesn't look unavailable", () => {
  assert.equal(lib.exposureFill(50), 5);
  assert.equal(lib.exposureFill(51), 5); // +0.02
  assert.equal(lib.exposureFill(47), 6); // -0.06
});

test("the pill names the direction and the signed mean", () => {
  assert.equal(lib.exposureLabel(15), "Negative (−0.70)");
  assert.equal(lib.exposureLabel(52.5), "Neutral (+0.05)");
  assert.equal(lib.exposureLabel(50), "Neutral (0.00)");
  assert.equal(lib.exposureLabel(72.5), "Positive (+0.45)");
});

// ── the events behind it ──

const company = (ticker, score) => ({ ticker, name: null, articles: 3, score });
const event = (rank, hurt, benefit, extra = {}) => ({
  rank, title: `Event ${rank}`, title_url: `https://news.example/${rank}`, symbols: ["INTC", "AMD"],
  article_count: 3, outlet_count: 2, first_published_at: "2026-12-01T09:00:00+00:00",
  last_published_at: "2026-12-02T09:00:00+00:00", articles: [],
  companies: { status: "ok", hurt, benefit }, ...extra,
});
const EVENTS = [
  event(2, [company("INTC", -0.8)], [company("AMD", 0.6)]),
  event(1, [], [company("INTC", 0.3)]),
  event(3, [company("AMD", -0.3)], []),
  event(4, [], [], { companies: { status: "not_calculated", hurt: [], benefit: [] } }),
];
const AS_OF = "2026-12-07T17:31:02+00:00";
const eventsState = (events = EVENTS, asOf = AS_OF) =>
  eventsApi.insightsEventsState({ api_version: "v1", status: "ok", reason: null, as_of: asOf, stale: false,
    rule_version: "events-v1", window_days: 7, limit: 5, events });

test("only the events that list the company count, top first, with its side and average", () => {
  assert.deepEqual(lib.eventsBehind("intc", EVENTS), [
    { rank: 1, title: "Event 1", url: "https://news.example/1", side: "benefit", score: 0.3 },
    { rank: 2, title: "Event 2", url: "https://news.example/2", side: "hurt", score: -0.8 },
  ]);
  assert.deepEqual(lib.eventsBehind("NVDA", EVENTS), []);
});

test("a link that isn't http(s) is dropped", () => {
  const [found] = lib.eventsBehind("INTC", [event(1, [company("INTC", -0.5)], [], { title_url: "javascript:alert(1)" })]);
  assert.equal(found.url, null);
});

test("the list is shown only while Insights still shows the events the score used", () => {
  assert.equal(lib.exposureEventsView("INTC", "2026-12-07", eventsState()).kind, "events");
  assert.equal(lib.exposureEventsView("INTC", "2026-12-06", eventsState()).kind, "refreshed");
  assert.equal(lib.exposureEventsView("INTC", null, eventsState()).kind, "refreshed");
  assert.equal(lib.exposureEventsView("INTC", "2026-12-07", { kind: "loading" }).kind, "loading");
  assert.equal(lib.exposureEventsView("INTC", "2026-12-07", { kind: "error" }).kind, "unavailable");
  assert.equal(lib.exposureEventsView("INTC", "2026-12-07", { kind: "unavailable" }).kind, "unavailable");
});

// ── the Score Breakdown row ──

const exposureComponent = (value) => ({
  name: "event_exposure", status: "ok", value, nominal_weight: 0.15, weight: 0.2, contribution: value * 0.2,
  input_as_of: "2026-12-07", input_version: "exposure-v1", record: null,
});
const scored = (value) => scoreApi.scoreState({
  api_version: "v1", symbol: "INTC",
  score: {
    status: "ok", value: 64.4, score_version: "score-v1", as_of: AS_OF, recommended: true,
    components: [
      { name: "fundamentals", status: "ok", value: 78, nominal_weight: 0.6, weight: 0.8, contribution: 62.4,
        input_as_of: "2025-06-30", input_version: "fundamentals-v1", record: { table: "fundamental_scores", id: 1 } },
      { name: "sentiment", status: "unavailable", value: null, nominal_weight: 0.25, weight: 0, contribution: 0,
        input_as_of: null, input_version: null, record: null },
      exposureComponent(value),
    ],
    missing: ["sentiment"],
  },
  explanation: { status: "ok", claims: [] },
});
const view = (value, events = eventsState()) =>
  render(createElement(ScoreBreakdown, { state: scored(value), symbol: "INTC", events }));
const exposureRow = (html) => html.slice(html.indexOf("exposure-factor"));

test("strong negative exposure is a long red bar with the signed mean in the pill", () => {
  const html = exposureRow(view(10));
  assert.match(html, /^exposure-factor confidence-band-low/);
  assert.match(html, /style="width:80%"/);
  assert.match(visibleText(html), /Event exposureNegative \(−0\.80\)/);
});

test("neutral exposure is a short amber bar; positive is green", () => {
  assert.match(exposureRow(view(52.5)), /^exposure-factor confidence-band-mixed[^]*style="width:5%"/);
  assert.match(exposureRow(view(72.5)), /^exposure-factor confidence-band-strong[^]*style="width:45%"/);
});

test("on tap: the events behind it, then weight, contribution, as-of and version", () => {
  const html = exposureRow(view(65));
  const text = visibleText(html);
  assert.match(text, /Events behind it/);
  assert.match(html, /<a href="https:\/\/news.example\/1" target="_blank" rel="noreferrer">Event 1<\/a>/);
  assert.match(text, /Event 1Benefit \(\+0\.30\)/);
  assert.match(text, /Event 2Hurt \(−0\.80\)/);
  assert.ok(text.indexOf("Event 1") < text.indexOf("Event 2"));
  assert.match(html, /<dt>Weight<\/dt><dd>20\.00% <span class="factor-nominal">\(nominal 15\.00%\)<\/span>/);
  assert.match(html, /<dt>Input as of<\/dt><dd>2026-12-07<\/dd><dt>Version<\/dt><dd>exposure-v1<\/dd>/);
});

test("the list says so when Insights moved on, is loading, or couldn't be loaded", () => {
  assert.match(view(30, eventsState(EVENTS, "2026-12-08T17:31:02+00:00")), /Insights has newer events than this score used/);
  assert.match(view(30, { kind: "loading" }), /Loading this week&#x27;s events/);
  assert.match(view(30, { kind: "error" }), /This week&#x27;s events couldn&#x27;t be loaded/);
  assert.match(view(30, eventsState([])), /None of this week&#x27;s events list this company any more/);
});

test("a missing event exposure still reads Unavailable, as before", () => {
  const state = scored(30);
  state.score.components[2] = { ...state.score.components[2], status: "unavailable", value: null };
  const html = render(createElement(ScoreBreakdown, { state, symbol: "INTC", events: eventsState() }));
  assert.match(visibleText(html), /Event exposureUnavailable/);
  assert.doesNotMatch(html, /exposure-factor/);
});

test("the other factors keep the score bands and value fill", () => {
  assert.match(view(30), /style="width:78%"/);
});
