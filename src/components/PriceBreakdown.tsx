import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { loadFairValue, type FairValueOk, type FairValueResponse } from "../api/fairValue";
import { loadPrice, type PriceResponse } from "../api/price";
import { assumedZeroLine, fairValueLabel, POSITION_BADGES, rate, reasonLine } from "../lib/fairValueFormat";
import { money, signedChange, tradingDay } from "../lib/priceFormat";

// S3-01 and decision 123: the Company page's Price Breakdown. The latest close comes from
// GET /v1/securities/{symbol}/price, and only licensed providers' closes are served (decision
// 118); with none, the card says "Price unavailable" and never shows a number (AC 4). The fair
// value range is Perennial's own estimate from SEC filings, from
// GET /v1/securities/{symbol}/fair-value: a low–high range with a base case, or a plain-language
// line when the company can't be valued. The two are fetched independently, so either one
// failing never hides the other. Labels follow the Figma card. The wording never calls a price
// a recommendation, and says the range is an estimate from past filings, not a price target.

export type PriceState =
  | { kind: "loading" }
  | { kind: "ready"; price: PriceResponse }
  | { kind: "error" };

export type FairValueState =
  | { kind: "loading" }
  | { kind: "ready"; fairValue: FairValueResponse }
  | { kind: "error" };

type Close = { value: number; currency: string };

function Day({ value }: { value: string }) {
  return <time dateTime={value}>{tradingDay(value)}</time>;
}

function Metric({ label, children }: { label: string; children: ReactNode }) {
  return <div className="detail-metric"><span>{label}</span><strong>{children}</strong></div>;
}

function Range({ price }: { price: PriceResponse }) {
  const { high_52w: high, low_52w: low, close, currency } = price;
  if (high === null || low === null || close === null || currency === null) {
    return <p className="detail-data-note">52-week range not available.</p>;
  }
  const position = high > low ? Math.min(1, Math.max(0, (close - low) / (high - low))) : 0.5;
  return <div className="price-range">
    <div className="price-range-ends">
      <span>52-week low<strong>{money(low, currency)}</strong>{price.low_52w_date && <small><Day value={price.low_52w_date} /></small>}</span>
      <span>52-week high<strong>{money(high, currency)}</strong>{price.high_52w_date && <small><Day value={price.high_52w_date} /></small>}</span>
    </div>
    <div className="price-range-track" role="img" aria-label={`Latest close is ${Math.round(position * 100)}% of the way from the 52-week low to the high`}>
      <span className="price-range-marker" style={{ left: `${(position * 100).toFixed(1)}%` }} />
    </div>
  </div>;
}

// The Fair value range cell: the range, or why there isn't one, never a guessed number.
function FairValueSummary({ state }: { state: FairValueState }) {
  if (state.kind === "loading") return <>Loading</>;
  if (state.kind === "error") return <>Not available</>;
  const fairValue = state.fairValue;
  if (fairValue.status === "unavailable") return <span className="fair-value-reason">{reasonLine(fairValue.reason)}</span>;
  return <>{money(fairValue.low, fairValue.currency)} – {money(fairValue.high, fairValue.currency)}</>;
}

// The estimate as a band with the base case marked. The scale stretches to include the latest
// close, so a close far outside the range shows how far, instead of being pinned to an end.
function FairValueBar({ fairValue, close }: { fairValue: FairValueOk; close: Close | null }) {
  const { low, base, high, currency } = fairValue;
  const price = close && close.currency === currency ? close.value : null;
  const min = price === null ? low : Math.min(low, price);
  const max = price === null ? high : Math.max(high, price);
  const at = (value: number) => (max > min ? ((value - min) / (max - min)) * 100 : 50);
  const range = `Estimated range ${money(low, currency)} to ${money(high, currency)}, base estimate ${money(base, currency)}.`;
  const where = price === null ? "" : ` Latest close ${money(price, currency)} is ${price < low ? "below" : price > high ? "above" : "within"} the estimate.`;

  return <div className="price-range fair-value-range">
    <div className="price-range-ends fair-value-ends">
      <span>Low estimate<strong>{money(low, currency)}</strong></span>
      <span>Base estimate<strong>{money(base, currency)}</strong></span>
      <span>High estimate<strong>{money(high, currency)}</strong></span>
    </div>
    <div className="fair-value-track" role="img" aria-label={range + where}>
      <span className="fair-value-band" style={{ left: `${at(low).toFixed(1)}%`, width: `${(at(high) - at(low)).toFixed(1)}%` }} />
      <span className="fair-value-base" style={{ left: `${at(base).toFixed(1)}%` }} />
      {price !== null && <span className="fair-value-price" style={{ left: `${at(price).toFixed(1)}%` }} />}
    </div>
    <p className="fair-value-legend" aria-hidden="true">
      <span><i className="fair-value-legend-band" />Estimated range</span>
      <span><i className="fair-value-legend-base" />Base estimate</span>
      {price !== null && <span><i className="fair-value-legend-price" />Latest close</span>}
    </p>
  </div>;
}

// "How is this estimated?": a button that shows and hides the method, the assumptions this
// response was computed with, and the inputs counted as 0. A native button, so it's
// keyboard-operable; aria-expanded and aria-controls tie it to the panel.
function HowEstimated({ fairValue }: { fairValue: FairValueResponse }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { assumptions, inputs, method } = fairValue;
  const scenario = (name: string) => assumptions?.scenarios.find((item) => item.name === name);
  const [low, base, high] = [scenario("low"), scenario("base"), scenario("high")];
  const details: string[] = [];

  if (assumptions && method !== "book_value" && inputs?.growth_rate != null) {
    details.push(`Growth used: ${rate(inputs.growth_rate)} a year to start, from the last 3 years of revenue (capped at ${rate(assumptions.growth_cap)}), slowing to ${rate(assumptions.terminal_growth)} over ${assumptions.years} years.`);
  }
  if (assumptions && method !== "book_value" && inputs?.fcf_margin != null) {
    details.push(`Cash flow margin used: ${rate(inputs.fcf_margin)} of revenue, the average of the last ${assumptions.margin_years} years.`);
  }
  if (assumptions && method === "book_value" && inputs?.return_on_equity != null) {
    details.push(`Return on equity used: ${rate(inputs.return_on_equity)}, the average of the last ${assumptions.roe_years} years.`);
  }
  if (low && base && high) {
    details.push(`Discount rates: ${rate(low.discount_rate)} for the low estimate, ${rate(base.discount_rate)} for the base and ${rate(high.discount_rate)} for the high.`);
    if (method !== "book_value") {
      details.push(`The low estimate assumes ${low.growth_multiplier}× the starting growth and the high ${high.growth_multiplier}×.`);
    }
  }
  if (method !== "book_value") details.push("Stock-based pay is counted as a cost.");
  for (const item of inputs?.assumed_zero ?? []) details.push(assumedZeroLine(item));

  return <div className="fair-value-how">
    <button type="button" className="fair-value-how-toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((value) => !value)}>
      How is this estimated?
    </button>
    <div id={panelId} className="fair-value-how-panel" hidden={!open}>
      <p>
        We estimate the cash the business will make for its owners over the coming years, then grow
        and discount it back to today, using its annual SEC filings. The low and high estimates use
        cautious and hopeful assumptions, and the base sits in between. Banks are valued from their
        book value and return on equity instead.
      </p>
      {details.length > 0 && <ul>{details.map((line) => <li key={line}>{line}</li>)}</ul>}
      <p>
        It's based on past filings, so it's not a price target, and the market price can sit far
        from it. This is an estimate, not financial advice. See the <Link to="/terms">Terms of Use</Link>.
      </p>
    </div>
  </div>;
}

function FairValueDetail({ state, close }: { state: FairValueState; close: Close | null }) {
  if (state.kind === "loading") return null;
  if (state.kind === "error") {
    return <div className="fair-value">
      <p className="detail-data-note" role="status">The fair value estimate couldn't be loaded right now.</p>
    </div>;
  }
  const fairValue = state.fairValue;
  if (fairValue.status === "unavailable") {
    return <div className="fair-value"><HowEstimated fairValue={fairValue} /></div>;
  }
  const badge = fairValue.position === null ? null : POSITION_BADGES[fairValue.position];
  return <div className="fair-value">
    <div className="fair-value-heading">
      <h3>{fairValueLabel(fairValue.method, fairValue.as_of)}</h3>
      {badge && <span className="fair-value-badge">{badge}</span>}
    </div>
    <FairValueBar fairValue={fairValue} close={close} />
    <p className="detail-data-note">
      Estimated from the company's FY {fairValue.as_of.slice(0, 4)} annual filings. It's not a price
      target, and the market price can sit far from it.
    </p>
    <HowEstimated fairValue={fairValue} />
  </div>;
}

export function PriceBreakdownView({ price: priceState, fairValue }: { price: PriceState; fairValue: FairValueState }) {
  const price = priceState.kind === "ready" && priceState.price.status === "ok" ? priceState.price : null;
  const badge = priceState.kind === "loading" ? "Loading" : price ? (price.stale ? "Older price" : "Latest close") : "Price unavailable";
  const shown = price && price.close !== null && price.currency !== null && price.as_of !== null
    ? { ...price, close: price.close, currency: price.currency, as_of: price.as_of } : null;

  return <section className="panel detail-data-card" aria-labelledby="price-breakdown-heading">
    <div className="detail-data-heading">
      <div><h2 id="price-breakdown-heading" className="detail-data-title">Price Breakdown</h2><p>Latest market price vs. fair value range</p></div>
      <span className={price && !price.stale ? "financial-chart-badge" : "detail-data-unavailable"}>{badge}</span>
    </div>
    {priceState.kind === "loading" ? <span className="loading-bar company-loading-line" aria-label="Loading price" />
      : !shown ? <>
        <div className="price-summary-grid">
          <Metric label="Current price">Price unavailable</Metric>
          <Metric label="Fair value range"><FairValueSummary state={fairValue} /></Metric>
        </div>
        <p className="detail-data-note price-unavailable-note" role="status">
          {priceState.kind === "error" ? "The price couldn't be loaded right now." : "No price from a licensed source is stored for this company yet."}
        </p>
        <FairValueDetail state={fairValue} close={null} />
      </>
      : <>
        <div className="price-summary-grid price-summary-grid-three">
          <Metric label="Current price">{money(shown.close, shown.currency)}</Metric>
          <Metric label="Day's change">
            {shown.change === null || shown.change_percent === null ? "Not available"
              : <span className={shown.change > 0 ? "price-up" : shown.change < 0 ? "price-down" : undefined}>
                {signedChange(shown.change, shown.change_percent, shown.currency)}
              </span>}
          </Metric>
          <Metric label="Fair value range"><FairValueSummary state={fairValue} /></Metric>
        </div>
        <Range price={shown} />
        <p className="price-source">
          Source: {shown.source} · Close of <Day value={shown.as_of} /> · {shown.currency}
        </p>
        {shown.stale && <p className="detail-data-note price-stale-note" role="status">
          This is the latest close we have. Newer prices haven't arrived yet.
        </p>}
        <FairValueDetail state={fairValue} close={{ value: shown.close, currency: shown.currency }} />
      </>}
  </section>;
}

const isAbort = (caught: unknown) => caught instanceof DOMException && caught.name === "AbortError";

// One price request and one fair value request per company page, each settling on its own: a
// failed request shows "Price unavailable" or "Not available" for that half only, never a guess.
export default function PriceBreakdown({ symbol }: { symbol: string }) {
  const [price, setPrice] = useState<{ symbol: string; state: PriceState }>({ symbol: "", state: { kind: "loading" } });
  const [fairValue, setFairValue] = useState<{ symbol: string; state: FairValueState }>({ symbol: "", state: { kind: "loading" } });

  useEffect(() => {
    if (!symbol) return;
    const controller = new AbortController();
    loadPrice(symbol, controller.signal).then((response) => {
      setPrice({ symbol, state: { kind: "ready", price: response } });
    }).catch((caught: unknown) => {
      if (!isAbort(caught)) setPrice({ symbol, state: { kind: "error" } });
    });
    loadFairValue(symbol, controller.signal).then((response) => {
      setFairValue({ symbol, state: { kind: "ready", fairValue: response } });
    }).catch((caught: unknown) => {
      if (!isAbort(caught)) setFairValue({ symbol, state: { kind: "error" } });
    });
    return () => controller.abort();
  }, [symbol]);

  return <PriceBreakdownView
    price={price.symbol === symbol ? price.state : { kind: "loading" }}
    fairValue={fairValue.symbol === symbol ? fairValue.state : { kind: "loading" }}
  />;
}
