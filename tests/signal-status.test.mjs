// Signal status on Market Health and the Watchlist: the daily price direction, from the licensed
// close against the previous close (Quote.changePercent). A move within ±0.5% is neutral, and
// with no price change the signal is neutral too, so the column only shows up, down or neutral.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { tsxLoader } from "./render-tsx.mjs";

const CSS = "// styles aren't needed to render";
const quote = (changePercent, extra = {}) => ({
  close: 115.06, changePercent, source: "Finnhub", asOf: "2026-12-04", stale: false, ...extra,
});

let loader, data, cell;
beforeEach(async () => {
  loader = await tsxLoader({ "./SignalCell.css": CSS });
  data = await loader.load("src/data.ts");
  cell = await loader.load("src/components/SignalCell.tsx");
});
afterEach(async () => { await loader.cleanup(); });

const render = (value) => renderToStaticMarkup(createElement(cell.default, { quote: value }));

test("a fall of 0.5% or more is down, a rise of 0.5% or more is up", () => {
  assert.equal(data.SIGNAL_NEUTRAL_BAND_PCT, 0.5);
  assert.equal(data.getSignalStatus(quote(0.5)), "up");
  assert.equal(data.getSignalStatus(quote(9.54)), "up");
  assert.equal(data.getSignalStatus(quote(-0.5)), "down");
  assert.equal(data.getSignalStatus(quote(-3.03)), "down");
});

test("a move inside ±0.5% is neutral", () => {
  for (const percent of [0.49, 0, -0.49, 0.000001]) assert.equal(data.getSignalStatus(quote(percent)), "neutral", `${percent}`);
});

test("a falling price is never shown as up (TWST −1.28% on Market Health)", () => {
  assert.equal(data.getSignalStatus(quote(-1.28)), "down");
});

test("with no price or no change the signal is neutral, never missing", () => {
  assert.equal(data.getSignalStatus(null), "neutral");
  assert.equal(data.getSignalStatus(undefined), "neutral");
  assert.equal(data.getSignalStatus(quote(null)), "neutral");
  assert.equal(data.getSignalStatus(quote(Number.NaN)), "neutral");
});

test("an older close still shows its direction", () => {
  assert.equal(data.getSignalStatus(quote(-2.18, { stale: true })), "down");
});

test("the cell draws an icon coloured by its signal and says what it means", () => {
  const up = render(quote(2.31));
  assert.match(up, /class="signal-icon signal-up"/);
  assert.match(up, /aria-label="Up 2\.31% from the previous close \(Dec 4, 2026 close\)"/);
  assert.match(up, /<svg/);

  const down = render(quote(-1.28));
  assert.match(down, /class="signal-icon signal-down"/);
  assert.match(down, /aria-label="Down 1\.28% from the previous close \(Dec 4, 2026 close\)"/);

  const flat = render(quote(0.12));
  assert.match(flat, /class="signal-icon signal-neutral"/);
  assert.match(flat, /aria-label="About the same as the previous close: \+0\.12% \(Dec 4, 2026 close\)"/);
});

test("with no price the cell shows neutral and says there is no change yet", () => {
  for (const value of [null, quote(null)]) {
    const html = render(value);
    assert.match(html, /class="signal-icon signal-neutral"/);
    assert.match(html, /aria-label="No recent price change yet"/);
  }
});

test("while prices load the cell shows a placeholder, not a signal", () => {
  const html = render(undefined);
  assert.match(html, /aria-label="Loading signal"/);
  assert.doesNotMatch(html, /signal-icon/);
});
