// S3-01 on Market Health and the Watchlist: each row shows the licensed close the dashboard API
// serves (backend #120, decision 119), "Older price" for a stale close, and "Price unavailable"
// with no number otherwise. The table names the source and trading day underneath.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { tsxLoader } from "./render-tsx.mjs";

const ROW = {
  name: "Palantir", ticker: "PLTR", sector: "Technology", confidence_score: 76, sentiment: "Neutral",
  reason: null, price: 182.41, change_percent: -1.175642, price_source: "Finnhub",
  price_as_of: "2026-11-13", price_stale: false,
};

let loader, dashboard, cell, format;
const originalFetch = globalThis.fetch;
beforeEach(async () => {
  loader = await tsxLoader();
  dashboard = await loader.load("src/api/dashboard.ts");
  cell = await loader.load("src/components/PriceCell.tsx");
  format = await loader.load("src/lib/priceFormat.ts");
});
afterEach(async () => { globalThis.fetch = originalFetch; await loader.cleanup(); });

async function quotesFor(...rows) {
  globalThis.fetch = async (url) => {
    assert.equal(url, "http://test.invalid/api/watchlist");
    return new Response(JSON.stringify({
      schema_version: "1", generated_at: "2026-11-14T00:00:00Z", affordable_growing: rows, popular_stable: [],
    }));
  };
  const payload = await dashboard.loadDashboardPayload();
  return payload.affordable_growing.map((company) => company.quote);
}

const render = (quote) => renderToStaticMarkup(createElement(cell.default, { quote }));

test("a licensed close becomes a quote with its source, day and change", async () => {
  assert.deepEqual(await quotesFor(ROW), [
    { close: 182.41, changePercent: -1.175642, source: "Finnhub", asOf: "2026-11-13", stale: false },
  ]);
});

test("a price without its source or day, or from an older backend, is never shown", async () => {
  const { price_source: _s, price_as_of: _d, price_stale: _t, ...older } = ROW;
  const quotes = await quotesFor(
    { ...ROW, ticker: "A", price_source: null },
    { ...ROW, ticker: "B", price_as_of: null },
    { ...older, ticker: "C" },
    { ...ROW, ticker: "D", price: null },
    { ...ROW, ticker: "E", price: 0 },
  );
  assert.deepEqual(quotes, [null, null, null, null, null]);
});

test("a stale close keeps its flag, and a missing change stays missing", async () => {
  const [quote] = await quotesFor({ ...ROW, price_stale: true, change_percent: null });
  assert.equal(quote.stale, true);
  assert.equal(quote.changePercent, null);
});

test("the cell shows the close and a falling change with a real minus sign", () => {
  const html = render({ close: 182.41, changePercent: -1.175642, source: "Finnhub", asOf: "2026-11-13", stale: false });
  assert.match(html, /<strong>\$182\.41<\/strong>/);
  assert.match(html, /class="metric-negative">−1\.18%/);
  assert.doesNotMatch(html, /Older price/);
});

test("a rising change is marked positive and a stale close says Older price", () => {
  const html = render({ close: 48.78, changePercent: 1.24, source: "Finnhub", asOf: "2026-10-30", stale: true });
  assert.match(html, /class="metric-positive">\+1\.24%/);
  assert.match(html, /Older price/);
});

test("with no licensed close the cell says Price unavailable and shows no number", () => {
  const html = render(null);
  assert.match(html, /Price unavailable/);
  assert.doesNotMatch(html, /\$|\d/);
});

test("while prices load the cell shows a placeholder", () => {
  assert.match(render(undefined), /aria-label="Loading price"/);
});

test("the footnote names every source and the newest trading day", () => {
  assert.equal(
    format.priceFootnote([
      { source: "Finnhub", asOf: "2026-11-12" }, { source: "Finnhub", asOf: "2026-11-13" },
    ]),
    "Prices: Finnhub · Close of Nov 13, 2026",
  );
  assert.equal(format.priceFootnote([]), null);
});
