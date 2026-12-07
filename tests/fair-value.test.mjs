// Decision 123: Perennial's fair value range in the Company page's Price Breakdown, from
// GET /v1/securities/{symbol}/fair-value. Covers the response check, the card's range, label,
// badge and bar, a line for every unavailable reason, the "How is this estimated?" panel,
// each half of the card surviving the other's failure, and the agreed wording. Synthetic
// tickers and numbers only.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { tsxLoader } from "./render-tsx.mjs";

const ASSUMPTIONS = {
  years: 10, terminal_growth: 0.025, growth_cap: 0.2, margin_years: 3, roe_years: 3,
  scenarios: [
    { name: "low", growth_multiplier: 0.5, discount_rate: 0.11 },
    { name: "base", growth_multiplier: 1.0, discount_rate: 0.095 },
    { name: "high", growth_multiplier: 1.5, discount_rate: 0.08 },
  ],
};
const DCF_INPUTS = {
  revenue: 1331.0, fcf_margin: 0.140784, free_cash_flow: 187.38, stock_based_compensation: 20.0,
  growth_rate: 0.1, cash: 600.0, debt: 350.0, book_value_per_share: null, return_on_equity: null,
  shares: 95.0, share_basis: "current", assumed_zero: [],
};
const OK = {
  api_version: "v1", symbol: "ZZFV", status: "ok", model_version: "fair-value-v2", method: "dcf",
  as_of: "2025-12-31", currency: "USD", low: 28.91, base: 41.84, high: 64.47,
  position: "in", price_as_of: "2026-11-13", inputs: DCF_INPUTS, assumptions: ASSUMPTIONS,
};
const BOOK = {
  ...OK, symbol: "ZZBK", method: "book_value", as_of: "2024-12-31", low: 31.2, base: 40.55, high: 58.1,
  inputs: { ...DCF_INPUTS, revenue: null, fcf_margin: null, free_cash_flow: null, stock_based_compensation: null,
    growth_rate: null, cash: null, debt: null, book_value_per_share: 36.5, return_on_equity: 0.118, shares: 40.0 },
};
const NEGATIVE_FCF = {
  api_version: "v1", symbol: "ZZNF", status: "unavailable", reason: "negative_free_cash_flow",
  model_version: "fair-value-v2", method: null, as_of: "2025-12-31", currency: null,
  low: null, base: null, high: null, position: null, price_as_of: null,
  inputs: { ...DCF_INPUTS, revenue: 200.0, fcf_margin: -0.2, free_cash_flow: -40.0, stock_based_compensation: 12.0,
    growth_rate: 0.2, cash: 15.0, debt: null, shares: 100.0, share_basis: "diluted", assumed_zero: ["debt"] },
  assumptions: ASSUMPTIONS,
};
const NOT_VALUED = {
  api_version: "v1", symbol: "ZZNV", status: "unavailable", reason: "not_valued", model_version: null,
  method: null, as_of: null, currency: null, low: null, base: null, high: null, position: null,
  price_as_of: null, inputs: null, assumptions: null,
};
const PRICE = {
  api_version: "v1", symbol: "ZZFV", status: "ok", source: "Finnhub", as_of: "2026-11-13",
  currency: "USD", close: 50, previous_close: 49, change: 1, change_percent: 2.040816,
  high_52w: 70, high_52w_date: "2026-03-02", low_52w: 30, low_52w_date: "2025-12-01", stale: false,
};
const NO_PRICE = {
  api_version: "v1", symbol: "ZZFV", status: "unavailable", source: null, as_of: null, currency: null,
  close: null, previous_close: null, change: null, change_percent: null, high_52w: null,
  high_52w_date: null, low_52w: null, low_52w_date: null, stale: false,
};
const REASONS = ["foreign_filer", "non_usd_reporting", "no_operating_cash_flow", "no_capex", "no_shares",
  "insufficient_history", "negative_free_cash_flow", "negative_equity_value", "low_return_on_equity", "not_valued"];
const BANNED = /buy|sell|undervalued|overvalued/i;

let loader, api, priceApi, view, format;
const originalFetch = globalThis.fetch;
beforeEach(async () => {
  loader = await tsxLoader();
  api = await loader.load("src/api/fairValue.ts");
  priceApi = await loader.load("src/api/price.ts");
  view = await loader.load("src/components/PriceBreakdown.tsx");
  format = await loader.load("src/lib/fairValueFormat.ts");
});
afterEach(async () => { globalThis.fetch = originalFetch; await loader.cleanup(); });

const render = (price, fairValue) => renderToStaticMarkup(
  createElement(MemoryRouter, null, createElement(view.PriceBreakdownView, { price, fairValue })));
const card = (fairValue, price = PRICE) => render({ kind: "ready", price }, { kind: "ready", fairValue });
const text = (html) => html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replaceAll("&amp;", "&")
  .replaceAll("&quot;", "\"").replace(/\s+/g, " ");
const without = (body, key) => Object.fromEntries(Object.entries(body).filter(([name]) => name !== key));

// The response check

test("the response check accepts the ok, unavailable and not_valued bodies", () => {
  for (const body of [OK, BOOK, NEGATIVE_FCF, NOT_VALUED, { ...OK, reason: null }, { ...OK, position: null, price_as_of: null }]) {
    assert.equal(api.isFairValueResponse(body), true, JSON.stringify(body));
  }
});

test("the response check refuses a bad status, method or position", () => {
  for (const bad of [{ ...OK, status: "partial" }, { ...OK, status: null }, { ...OK, method: "multiples" },
    { ...OK, position: "inside" }, { ...OK, position: "" }, { ...OK, inputs: { ...DCF_INPUTS, share_basis: "basic" } }]) {
    assert.equal(api.isFairValueResponse(bad), false, JSON.stringify(bad));
  }
});

test("the response check refuses a missing field", () => {
  const keys = Object.keys(OK).filter((key) => key !== "reason");
  for (const key of keys) assert.equal(api.isFairValueResponse(without(OK, key)), false, `missing ${key}`);
  for (const key of Object.keys(DCF_INPUTS)) {
    assert.equal(api.isFairValueResponse({ ...OK, inputs: without(DCF_INPUTS, key) }), false, `missing inputs.${key}`);
  }
  for (const key of Object.keys(ASSUMPTIONS)) {
    assert.equal(api.isFairValueResponse({ ...OK, assumptions: without(ASSUMPTIONS, key) }), false, `missing assumptions.${key}`);
  }
  assert.equal(api.isFairValueResponse(without(NOT_VALUED, "reason")), false, "unavailable without a reason");
});

test("the response check refuses a value that isn't a number, or a range that can't be shown", () => {
  for (const bad of [null, [], "ok", { ...OK, low: "28.91" }, { ...OK, base: Infinity }, { ...OK, high: null },
    { ...OK, inputs: { ...DCF_INPUTS, cash: "600" } }, { ...OK, inputs: { ...DCF_INPUTS, assumed_zero: [0] } },
    { ...OK, assumptions: { ...ASSUMPTIONS, years: "10" } },
    { ...OK, assumptions: { ...ASSUMPTIONS, scenarios: [{ name: "low", growth_multiplier: 0.5, discount_rate: "11%" }] } },
    { ...OK, low: 0 }, { ...OK, low: 70 }, { ...OK, as_of: "FY2025" }, { ...OK, reason: "not_valued" },
    { ...NOT_VALUED, low: 12.5 }, { ...NOT_VALUED, position: "in" }, { ...NOT_VALUED, reason: "" }]) {
    assert.equal(api.isFairValueResponse(bad), false, JSON.stringify(bad));
  }
});

test("loadFairValue requests the canonical symbol once and caches the answer", async () => {
  const urls = [];
  globalThis.fetch = async (url) => { urls.push(String(url)); return Response.json(OK); };
  assert.deepEqual(await api.loadFairValue(" zzfv "), OK);
  await api.loadFairValue("ZZFV");
  assert.deepEqual(urls, ["http://test.invalid/v1/securities/ZZFV/fair-value"]);
});

test("loadFairValue turns an error status or a malformed body into a FairValueApiError", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ detail: "x", code: "unknown_security" }), { status: 404 });
  await assert.rejects(api.loadFairValue("ZZNONE"), (error) => error instanceof api.FairValueApiError && error.status === 404);
  globalThis.fetch = async () => Response.json({ ...OK, method: "guess" });
  await assert.rejects(api.loadFairValue("ZZBAD"), api.FairValueApiError);
});

test("a failing fair value request doesn't stop the price from loading", async () => {
  globalThis.fetch = async (url) => String(url).endsWith("/fair-value")
    ? new Response("{}", { status: 500 }) : Response.json(PRICE);
  const [price, fairValue] = await Promise.allSettled([priceApi.loadPrice("ZZFV"), api.loadFairValue("ZZFV")]);
  assert.equal(price.status, "fulfilled");
  assert.equal(fairValue.status, "rejected");
});

// The card

test("an ok DCF range shows low – high, the label with its fiscal year, and the base estimate", () => {
  const html = card(OK);
  assert.match(html, /Fair value range<\/span><strong>\$28\.91 – \$64\.47</);
  assert.match(html, /Estimated fair value \(DCF, as of FY 2025\)/);
  assert.match(html, /Base estimate<strong>\$41\.84/);
  assert.match(html, /Current price<\/span><strong>\$50\.00/);
  assert.doesNotMatch(html, /N\/A/);
});

test("each position gets its badge", () => {
  const badges = { below: "Price below estimate", in: "Within estimate", above: "Price above estimate" };
  for (const [position, badge] of Object.entries(badges)) {
    const html = card({ ...OK, position });
    assert.match(html, new RegExp(`class="fair-value-badge">${badge}<`), position);
    for (const other of Object.values(badges).filter((item) => item !== badge)) assert.doesNotMatch(html, new RegExp(other));
  }
});

test("no badge when the position is null", () => {
  const html = card({ ...OK, position: null, price_as_of: null });
  assert.doesNotMatch(html, /fair-value-badge|below estimate|Within estimate|above estimate/);
  assert.match(html, /\$28\.91 – \$64\.47/);
});

test("the bar marks the base and places the close, stretching to fit a close far outside the range", () => {
  // Scale 28.91..64.47: base at 36.4%, close 50 at 59.3%.
  const inside = card(OK);
  assert.match(inside, /class="fair-value-band" style="left:0\.0%;width:100\.0%"/);
  assert.match(inside, /class="fair-value-base" style="left:36\.4%"/);
  assert.match(inside, /class="fair-value-price" style="left:59\.3%"/);
  assert.match(inside, /Latest close \$50\.00 is within the estimate/);

  // A large gap is normal: a synthetic $38–$141 range against a $1,400 close.
  const far = card({ ...OK, low: 38, base: 72, high: 141, position: "above" }, { ...PRICE, close: 1400 });
  assert.match(far, /class="fair-value-band" style="left:0\.0%;width:7\.6%"/);
  assert.match(far, /class="fair-value-price" style="left:100\.0%"/);
  assert.match(far, /Price above estimate/);
  assert.match(text(far), /not a price target, and the market price can sit far from it/);
});

test("book value is labelled as such, with return on equity and no cash flow lines", () => {
  const html = text(card(BOOK));
  assert.match(html, /Estimated fair value \(book value, as of FY 2024\)/);
  assert.match(html, /Return on equity used: 11\.8%, the average of the last 3 years\./);
  assert.match(html, /Discount rates: 11% for the low estimate, 9\.5% for the base and 8% for the high\./);
  assert.doesNotMatch(html, /DCF|Growth used|Cash flow margin|Stock-based pay is counted/);
});

test("every unavailable reason shows its own plain-language line instead of a number", () => {
  const lines = new Set();
  for (const reason of REASONS) {
    const html = card({ ...NEGATIVE_FCF, reason });
    const line = format.REASON_LINES[reason];
    assert.ok(line, `no line for ${reason}`);
    lines.add(line);
    assert.match(text(html), new RegExp(`Fair value range ${line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`), reason);
    assert.doesNotMatch(html, /fair-value-track|fair-value-badge|Estimated fair value \(/, reason);
  }
  assert.equal(lines.size, REASONS.length, "each reason has a different line");
  assert.match(text(card(NEGATIVE_FCF)), /Not yet profitable, so there's no cash flow to value/);
  assert.match(text(card({ ...NEGATIVE_FCF, reason: "foreign_filer" })), /Files outside the US; we can't value its US shares yet/);
  assert.match(text(card({ ...NEGATIVE_FCF, reason: "some_new_reason" })), /We can't estimate a fair value for this company yet/);
});

test("not_valued, staging's state until the job runs, says it isn't calculated yet", () => {
  const html = card(NOT_VALUED);
  assert.match(html, /Fair value range<\/span><strong><span class="fair-value-reason">Fair value not calculated yet</);
  assert.match(html, /How is this estimated\?/);
  assert.match(html, /Current price<\/span><strong>\$50\.00/);
});

test("the fair value request failing still shows the price", () => {
  const html = render({ kind: "ready", price: PRICE }, { kind: "error" });
  assert.match(html, /Current price<\/span><strong>\$50\.00/);
  assert.match(html, /52-week low<strong>\$30\.00/);
  assert.match(html, /Fair value range<\/span><strong>Not available</);
  assert.match(text(html), /The fair value estimate couldn't be loaded right now\./);
});

test("the price failing or unavailable still shows the fair value", () => {
  for (const price of [{ kind: "ready", price: NO_PRICE }, { kind: "error" }]) {
    const html = render(price, { kind: "ready", fairValue: { ...OK, position: null, price_as_of: null } });
    assert.match(html, /Current price<\/span><strong>Price unavailable/);
    assert.match(html, /Fair value range<\/span><strong>\$28\.91 – \$64\.47</);
    assert.match(html, /Estimated fair value \(DCF, as of FY 2025\)/);
    assert.match(html, /class="fair-value-base" style="left:36\.4%"/);
    assert.doesNotMatch(html, /fair-value-price|Latest close \$/);
  }
});

test("the fair value still loading leaves the price in place", () => {
  const html = render({ kind: "ready", price: PRICE }, { kind: "loading" });
  assert.match(html, /\$50\.00/);
  assert.match(html, /Fair value range<\/span><strong>Loading</);
});

test("\"How is this estimated?\" is a collapsed button tied to its panel, with this response's assumptions", () => {
  const html = card({ ...OK, inputs: { ...DCF_INPUTS, cash: null, assumed_zero: ["cash", "stock_based_compensation"] } });
  const button = html.match(/<button type="button" class="fair-value-how-toggle" aria-expanded="false" aria-controls="([^"]+)">How is this estimated\?<\/button>/);
  assert.ok(button, "a native button, collapsed, with aria-controls");
  assert.match(html, new RegExp(`<div id="${button[1]}" class="fair-value-how-panel" hidden="">`));
  const panel = text(html);
  assert.match(panel, /cash the business will make for its owners/);
  assert.match(panel, /cautious and hopeful assumptions/);
  assert.match(panel, /Banks are valued from their book value and return on equity instead/);
  assert.match(panel, /Growth used: 10% a year to start, from the last 3 years of revenue \(capped at 20%\), slowing to 2\.5% over 10 years\./);
  assert.match(panel, /Cash flow margin used: 14\.1% of revenue, the average of the last 3 years\./);
  assert.match(panel, /Discount rates: 11% for the low estimate, 9\.5% for the base and 8% for the high\./);
  assert.match(panel, /The low estimate assumes 0\.5× the starting growth and the high 1\.5×\./);
  assert.match(panel, /Stock-based pay is counted as a cost\./);
  assert.match(panel, /Cash wasn't reported and counts as 0\./);
  assert.match(panel, /Stock-based pay wasn't reported and counts as 0\./);
  assert.match(panel, /This is an estimate, not financial advice\./);
  assert.match(html, /See the <a href="\/terms"[^>]*>Terms of Use<\/a>\./, "links to the Terms page");
});

test("none of the banned words appear in any state of the card", () => {
  const states = [
    card(OK), card(BOOK), card(NOT_VALUED), card({ ...OK, position: "below" }), card({ ...OK, position: "above" }),
    card({ ...OK, position: null }), card(OK, NO_PRICE), render({ kind: "error" }, { kind: "error" }),
    render({ kind: "loading" }, { kind: "loading" }),
    ...REASONS.map((reason) => card({ ...NEGATIVE_FCF, reason })), card({ ...NEGATIVE_FCF, reason: "some_new_reason" }),
  ];
  for (const html of states) assert.doesNotMatch(html, BANNED);
  for (const line of [...Object.values(format.REASON_LINES), ...Object.values(format.POSITION_BADGES), format.GENERAL_REASON_LINE]) {
    assert.doesNotMatch(line, BANNED);
  }
});
