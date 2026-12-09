import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { tsxLoader } from "./render-tsx.mjs";

let loader, eventTickers, addEvent, addTicker, Card, View;
before(async () => {
  loader = await tsxLoader();
  ({ eventWatchlistTickers: eventTickers, addEventToWatchlist: addEvent } = await loader.load("src/lib/eventWatchlist.ts"));
  ({ addWatchlistTicker: addTicker } = await loader.load("src/lib/watchlistAddition.ts"));
  Card = (await loader.load("src/components/NewsEventCard.tsx")).default;
  ({ InsightsView: View } = await loader.load("src/pages/Insights.tsx"));
});
after(() => loader.cleanup());

const company = (ticker) => ({ ticker, name: `Synthetic ${ticker}`, articles: 3, score: 0.4 });
const companies = { status: "ok", benefit: [company("ZZGAIN")], hurt: [{ ...company("ZZHURT"), score: -0.4 }] };
const event = { rank: 1, title: "Synthetic event", title_url: "https://example.invalid/news", symbols: ["ZZGAIN", "ZZHURT", "ZZNEUTRAL"], article_count: 3, outlet_count: 2, first_published_at: "2026-12-08T12:00:00Z", last_published_at: "2026-12-08T13:00:00Z", articles: [], companies };
const render = (el) => renderToStaticMarkup(createElement(MemoryRouter, null, el));
const card = (props = {}) => render(createElement(Card, { event, onAddToWatchlist: async () => {}, ...props }));
const additionState = (...saved) => ({ saved: new Set(saved), pending: new Map() });

test("each event contributes the union of benefit and hurt, excluding other ticker tags", () => {
  assert.deepEqual(eventTickers(companies), ["ZZGAIN", "ZZHURT"]);
  assert.deepEqual(eventTickers({ ...companies, hurt: [company("ZZGAIN"), company("ZZHURT")] }), ["ZZGAIN", "ZZHURT"]);
  assert.deepEqual(eventTickers(undefined), []);
  assert.deepEqual(eventTickers({ status: "not_calculated", benefit: [], hurt: [] }), []);
});

test("already-watched companies and duplicates never call the add API", async () => {
  const calls = [];
  const result = await addEvent(["ZZGAIN", "ZZHURT", "ZZGAIN"], (t) => t === "ZZGAIN", async (t) => calls.push(t));
  assert.deepEqual(calls, ["ZZHURT"]);
  assert.deepEqual(result, { added: ["ZZHURT"], failed: [] });
});

test("partial failures keep successful adds and retry only unsaved companies", async () => {
  const saved = new Set(["EXISTING"]), calls = [];
  let fail = true;
  const add = async (t) => {
    calls.push(t);
    if (t === "ZZHURT" && fail) throw new Error("Network unavailable");
    saved.add(t);
  };
  const tickers = ["EXISTING", "ZZGAIN", "ZZHURT", "ZZOTHER"];
  assert.deepEqual(await addEvent(tickers, (t) => saved.has(t), add), { added: ["ZZGAIN", "ZZOTHER"], failed: ["ZZHURT"] });
  assert.deepEqual([...saved], ["EXISTING", "ZZGAIN", "ZZOTHER"]);
  fail = false;
  assert.deepEqual(await addEvent(tickers, (t) => saved.has(t), add), { added: ["ZZHURT"], failed: [] });
  assert.deepEqual(calls, ["ZZGAIN", "ZZHURT", "ZZOTHER", "ZZHURT"]);
});

test("an empty event or entirely existing watchlist needs no writes", async () => {
  const unexpected = async () => assert.fail("must not add");
  assert.deepEqual(await addEvent([], () => false, unexpected), { added: [], failed: [] });
  assert.deepEqual(await addEvent(["ZZGAIN"], () => true, unexpected), { added: [], failed: [] });
});

test("simultaneous adds share one request and stay unsaved until the API succeeds", async () => {
  const state = additionState(), notifications = [], requests = [];
  let release;
  const save = (t) => { requests.push(t); return new Promise((resolve) => { release = resolve; }); };
  const first = addTicker("ZZGAIN", state, save, (t) => notifications.push(t));
  const second = addTicker("ZZGAIN", state, save, (t) => notifications.push(t));
  assert.equal(first, second);
  assert.deepEqual(requests, ["ZZGAIN"]);
  assert.equal(state.saved.has("ZZGAIN"), false);
  release();
  await Promise.all([first, second]);
  assert.equal(state.saved.has("ZZGAIN"), true);
  assert.deepEqual(notifications, ["ZZGAIN"]);
  await addTicker("ZZGAIN", state, save, (t) => notifications.push(t));
  assert.deepEqual(requests, ["ZZGAIN"]);
});

test("a failed shared add marks nothing saved and can be retried", async () => {
  const state = additionState(), notifications = [];
  let reject;
  const save = () => new Promise((_, fail) => { reject = fail; });
  const first = addTicker("ZZGAIN", state, save, (t) => notifications.push(t));
  const second = addTicker("ZZGAIN", state, save, (t) => notifications.push(t));
  const finished = Promise.allSettled([first, second]);
  reject(new Error("API unavailable"));
  assert.ok((await finished).every((r) => r.status === "rejected"));
  assert.equal(state.saved.size, 0);
  assert.equal(state.pending.size, 0);
  assert.deepEqual(notifications, []);
  await addTicker("ZZGAIN", state, async () => {}, (t) => notifications.push(t));
  assert.deepEqual(notifications, ["ZZGAIN"]);
});

test("overlapping events issue only one write per ticker even with older card state", async () => {
  const state = additionState(), requests = [];
  const save = async (t) => { requests.push(t); };
  const add = (t) => addTicker(t, state, save, () => {});
  await Promise.all([
    addEvent(["ZZGAIN", "ZZHURT"], () => false, add),
    addEvent(["ZZHURT", "ZZGAIN"], () => false, add),
  ]);
  assert.deepEqual(requests.sort(), ["ZZGAIN", "ZZHURT"]);
});

test("every event has one Add all action beneath the impact lists and no Bookmark action", () => {
  const markup = card();
  assert.equal((markup.match(/class="btn-primary event-add-all"/g) ?? []).length, 1);
  assert.match(markup, /Add all to watchlist/);
  assert.doesNotMatch(markup, />Bookmark</);
  assert.ok(markup.indexOf("event-footer") > markup.indexOf("event-affects-columns"));
  const state = { kind: "events", asOf: "2026-12-08T14:00:00Z", ruleVersion: "events-v1", stale: false, events: [event, { ...event, rank: 2 }] };
  const page = render(createElement(View, { state, onRetry() {}, onAddToWatchlist: async () => {} }));
  assert.equal((page.match(/class="btn-primary event-add-all"/g) ?? []).length, 2);
});

test("all-watched, empty and loading actions are disabled with clear labels", () => {
  assert.match(card({ isWatched: () => true }), /<button[^>]*event-add-all[^>]*disabled[^>]*>[\s\S]*?All on watchlist<\/button>/);
  assert.match(card({ event: { ...event, companies: { status: "ok", benefit: [], hurt: [] } } }), /<button[^>]*event-add-all[^>]*disabled[^>]*>[\s\S]*?No companies to add<\/button>/);
  assert.match(card({ watchlistLoading: true }), /<button[^>]*event-add-all[^>]*disabled[^>]*>[\s\S]*?Loading watchlist…<\/button>/);
  assert.doesNotMatch(card({ isWatched: (t) => t === "ZZGAIN" }), /All on watchlist/);
});
