// Local mock of the backend routes the company page calls, for building the score card
// (S2-01) and why-panel (S2-03) before GET /v1/securities/{symbol}/score is deployed.
// Plain Node, no packages:
//
//   npm run mock-api                       # http://localhost:8787
//   VITE_API_URL=http://localhost:8787     # in .env.local, then npm run dev
//
// Routes: GET /v1/watchlist (published ranks/signals), GET /api/watchlist
// (company display metadata), GET /v1/securities/{symbol} (company
// details), GET /v1/securities/{symbol}/score (backend #77's contract) and
// GET /v1/securities/{symbol}/sentiment, /sentiment/trend and /sentiment/articles (S3-02
// Sentiment Pulse) and GET /v1/insights/events (S4-01; MOCK_EVENTS=ok|stale|empty|unavailable
// picks the state, default ok). Each ticker in
// the fixtures file is one state; an unknown ticker is 404 unknown_security, as the API
// does. The fixtures are re-read on every request, so edits show up without a restart.
// MOCK_FIXTURES points at another fixtures file; MOCK_DELAY_MS slows every response.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.MOCK_API_PORT ?? 8787);
const DELAY_MS = Number(process.env.MOCK_DELAY_MS ?? 0);
const FIXTURES = process.env.MOCK_FIXTURES
  ?? fileURLToPath(new URL("./mock-score-fixtures.json", import.meta.url));
const AS_OF = "2026-11-05T17:02:11+00:00";

const UNKNOWN = { detail: "no security has that ticker", code: "unknown_security" };

async function securities() {
  return JSON.parse(await readFile(FIXTURES, "utf8")).securities;
}

// A fixture's summary is either text, served with a mock source, or a full summary
// object (text, source, as_of) as exported from a real database.
function summaryOf(entry) {
  if (!entry.summary) return null;
  if (typeof entry.summary === "object") return entry.summary;
  return { text: entry.summary, source: { name: "Mock fixture", url: "https://example.invalid/" }, as_of: AS_OF };
}

function security(symbol, entry) {
  return {
    symbol,
    name: entry.name ?? null,
    sector: entry.sector ?? null,
    summary: summaryOf(entry),
  };
}

function dashboardRow(symbol, entry) {
  return {
    name: entry.name ?? symbol,
    ticker: symbol,
    sector: entry.sector ?? "Unclassified",
    // A fixture's "price" ({ close, change_percent, as_of, stale }) is a licensed Finnhub close,
    // served as backend #120 does; without one, every price field is empty.
    price: entry.price?.close ?? null,
    change_percent: entry.price?.change_percent ?? null,
    price_source: entry.price ? "Finnhub" : null,
    price_as_of: entry.price?.as_of ?? null,
    price_stale: entry.price?.stale ?? false,
    confidence_score: entry.score?.value ?? null,
    sentiment: "Neutral",
    reason: summaryOf(entry)?.text ?? null,
  };
}

// A fixture's "trend" is up to 30 values, oldest first (null: no reading that day), for the
// 30 UTC days ending today; missing days are null.
function trend(values = []) {
  const end = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
  const day = (offset) => new Date(end - (29 - offset) * 86_400_000).toISOString().slice(0, 10);
  const padded = [...Array(Math.max(0, 30 - values.length)).fill(null), ...values.slice(-30)];
  return {
    days: 30, start: day(0), end: day(29),
    points: padded.map((value, offset) => ({ date: day(offset), value })),
  };
}

async function route(path) {
  const all = await securities();
  if (path === "/v1/watchlist") {
    const tickers = Object.keys(all);
    const half = Math.ceil(tickers.length / 2);
    const ranked = (symbols, bucket) => symbols.map((ticker, index) => ({
      ticker, bucket, rank: index + 1,
      signals: { ark: all[ticker].signals?.ark ?? null, insider: all[ticker].signals?.insider ?? null, congress: null, short_interest: null },
      source_dates: { ark: null, insider: null, congress: null, short_interest: null },
      warnings: [],
    }));
    return [200, {
      api_version: "v1",
      publication: { id: 1, created_at: AS_OF, ranking_version: "watchlist-v5", demo: true },
      watchlist: {
        schema_version: "1.0", generated_at: AS_OF, ranking_version: "watchlist-v5",
        affordable_growing: ranked(tickers.slice(0, half), "affordable_growing"),
        popular_stable: ranked(tickers.slice(half), "popular_stable"),
        unresolved: [], errors: [],
      },
    }];
  }
  if (path === "/api/watchlist") {
    const rows = Object.entries(all).map(([symbol, entry]) => dashboardRow(symbol, entry));
    const half = Math.ceil(rows.length / 2);
    return [200, {
      schema_version: "1.0",
      generated_at: AS_OF,
      affordable_growing: rows.slice(0, half),
      popular_stable: rows.slice(half),
    }];
  }
  if (path === "/v1/insights/events") return [200, insightsEvents(process.env.MOCK_EVENTS ?? "ok")];
  const match = path.match(/^\/v1\/securities\/([^/]+)(\/score|\/sentiment|\/sentiment\/trend|\/sentiment\/articles)?$/);
  if (!match) return [404, { detail: "Not Found" }];
  const symbol = decodeURIComponent(match[1]).trim().toUpperCase();
  const entry = all[symbol];
  if (!entry) return [404, UNKNOWN];
  if (!match[2]) return [200, { api_version: "v1", security: security(symbol, entry) }];
  if (match[2] === "/sentiment/articles") {
    const sentiment = entry.sentiment ?? { status: "unavailable", reason: "no_reading" };
    if (sentiment.status !== "ok") return [200, { api_version: "v1", symbol, status: "unavailable", reason: sentiment.reason }];
    const articles = (entry.articles ?? []).slice(0, 5).map((article, index) => ({ rank: index + 1, ...article }));
    return [200, { api_version: "v1", symbol, status: "ok", tallied_on: sentiment.tallied_on, count: sentiment.news.count, articles }];
  }
  if (match[2] === "/sentiment/trend") return [200, { api_version: "v1", symbol, ...trend(entry.trend) }];
  if (match[2] === "/sentiment") {
    const sentiment = entry.sentiment ?? { status: "unavailable", reason: "no_reading" };
    return [200, { api_version: "v1", symbol, ...sentiment }];
  }
  if (entry.status) return [entry.status, entry.body];
  return [200, { api_version: "v1", symbol, score: entry.score, explanation: entry.explanation }];
}

// S4-01: invented events in the route's shape (docs/technical-specs/API.md in the backend).
function insightsEvents(state) {
  const base = { api_version: "v1", status: "ok", reason: null, as_of: AS_OF, stale: false,
    rule_version: "events-v1", window_days: 7, limit: 5, events: [] };
  if (state === "unavailable") return { ...base, status: "unavailable", reason: "no_run", as_of: null };
  if (state === "empty") return base;
  const story = (n, outlet, at, headline, summary = `Mock summary of story ${n}, as the outlet wrote it.`) => ({
    headline, outlet, url: `https://example.invalid/news/${n}`, published_at: at, summary,
  });
  const events = [
    { symbols: ["NVDA"], title: "Mock: chipmaker's board replaces its chief executive",
      companies: { status: "ok", hurt: [{ ticker: "NVDA", name: "Mock NVIDIA Corp", articles: 4, score: -0.61 }], benefit: [] },
      stories: [
      story(1, "Reuters", "2026-11-03T13:05:00+00:00", "Mock: chipmaker's board replaces its chief executive"),
      story(2, "Yahoo", "2026-11-03T15:20:00+00:00", "Mock: CEO out after surprise board vote"),
      story(3, "CNBC", "2026-11-04T09:10:00+00:00", "Mock: what the leadership change means for investors"),
      story(4, "MarketWatch", "2026-11-04T18:40:00+00:00", "Mock: shares swing after the board's decision"),
    ] },
    { symbols: ["AMD", "INTC"], title: "Mock: two chipmakers sign a packaging deal",
      companies: { status: "ok", hurt: [], benefit: [{ ticker: "AMD", name: "Mock Advanced Micro Devices", articles: 3, score: 0.44 }] },
      stories: [
      story(5, "Reuters", "2026-11-02T12:00:00+00:00", "Mock: two chipmakers sign a packaging deal"),
      story(6, "Yahoo", "2026-11-02T14:30:00+00:00", "Mock: packaging partnership announced"),
      story(7, "Yahoo", "2026-11-03T08:15:00+00:00", "Mock: analysts weigh the new partnership"),
    ] },
  ].map((event, index) => ({
    rank: index + 1, title: event.title, title_url: event.stories[0].url,
    description: event.stories[0].summary, symbols: event.symbols,
    article_count: event.stories.length, outlet_count: new Set(event.stories.map((s) => s.outlet)).size,
    first_published_at: event.stories[0].published_at, last_published_at: event.stories.at(-1).published_at,
    articles: event.stories, companies: event.companies,
  }));
  return { ...base, stale: state === "stale", events };
}

createServer(async (request, response) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Cache-Control": "no-cache",
  };
  if (request.method === "OPTIONS") {
    response.writeHead(204, headers).end();
    return;
  }
  let status = 405;
  let body = { detail: "method not allowed" };
  if (request.method === "GET") {
    try {
      [status, body] = await route(new URL(request.url, "http://mock").pathname);
    } catch (caught) {
      [status, body] = [500, { detail: `mock failed: ${caught.message}`, code: "internal_error" }];
    }
  }
  if (DELAY_MS > 0) await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  response.writeHead(status, { ...headers, "Content-Type": "application/json" }).end(JSON.stringify(body));
  console.log(`${request.method} ${request.url} -> ${status}`);
}).listen(PORT, "127.0.0.1", () => {
  console.log(`mock API on http://localhost:${PORT} (fixtures: ${FIXTURES})`);
});
