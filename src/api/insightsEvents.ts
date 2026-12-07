// GET /v1/insights/events (S4-01): this week's top company news events, built nightly from
// the stored Finnhub company news by grouping rule events-v1.
// Contract: the backend's docs/technical-specs/API.md ("GET /v1/insights/events").

export type EventArticle = {
  headline: string;
  outlet: string;
  url: string;
  published_at: string;
  summary?: string | null; // the article's own summary, as Finnhub stores it
};

// S4-03 / S4-02: a company the event names, with how the event's own articles read for it.
export type EventCompany = {
  ticker: string;
  name: string | null;
  articles: number; // how many of the event's articles are scored for this company
  score: number; // their average sentiment score, -1 to 1
};

// "hurt": unfavourable coverage; "benefit": favourable coverage. "not_calculated" for an
// event stored before the backend worked this out.
export type EventCompanies = {
  status: "ok" | "not_calculated";
  hurt: EventCompany[];
  benefit: EventCompany[];
};

export type EventDirection = "hurt" | "benefit";

export type NewsEvent = {
  rank: number;
  title: string;
  title_url: string;
  description?: string | null; // the title article's summary, word for word (decision 125)
  symbols: string[];
  article_count: number;
  outlet_count: number;
  first_published_at: string;
  last_published_at: string;
  articles: EventArticle[];
  companies?: EventCompanies; // absent from a backend older than S4-03
};

export type InsightsEventsResponse = {
  api_version: string;
  status: "ok" | "unavailable";
  reason: string | null;
  as_of: string | null;
  stale: boolean;
  rule_version: string;
  window_days: number;
  limit: number;
  events: NewsEvent[];
};

export class InsightsEventsApiError extends Error {
  status: number | null;
  code: string | null;

  constructor(message: string, status: number | null, code: string | null = null) {
    super(message);
    this.name = "InsightsEventsApiError";
    this.status = status;
    this.code = code;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const isOptionalText = (value: unknown) => value === undefined || value === null || typeof value === "string";
const isTime = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1;

function isArticle(value: unknown): value is EventArticle {
  return isObject(value)
    && typeof value.headline === "string" && value.headline.trim() !== ""
    && typeof value.outlet === "string"
    && typeof value.url === "string"
    && isTime(value.published_at)
    && isOptionalText(value.summary);
}

function isCompany(value: unknown): value is EventCompany {
  return isObject(value)
    && typeof value.ticker === "string" && value.ticker !== ""
    && (value.name === null || typeof value.name === "string")
    && isCount(value.articles)
    && typeof value.score === "number" && value.score >= -1 && value.score <= 1;
}

// The lists are refused, not repaired, when a company is on both (S4-03 AC3), is listed
// twice, isn't one the event names, or sits on the wrong side of zero.
function isCompanies(value: unknown, symbols: string[], articleCount: number): value is EventCompanies {
  if (!isObject(value)) return false;
  const { hurt, benefit } = value;
  if (!Array.isArray(hurt) || !Array.isArray(benefit) || !hurt.every(isCompany) || !benefit.every(isCompany)) return false;
  if (value.status === "not_calculated") return hurt.length === 0 && benefit.length === 0;
  if (value.status !== "ok") return false;
  const all = [...hurt, ...benefit];
  return new Set(all.map((company) => company.ticker)).size === all.length
    && all.every((company) => symbols.includes(company.ticker) && company.articles <= articleCount)
    && hurt.every((company) => company.score < 0)
    && benefit.every((company) => company.score > 0);
}

function isEvent(value: unknown, index: number): value is NewsEvent {
  if (!isObject(value)) return false;
  const { articles, symbols } = value;
  if (value.companies !== undefined
    && !(Array.isArray(symbols) && typeof value.article_count === "number"
      && isCompanies(value.companies, symbols as string[], value.article_count))) return false;
  return value.rank === index + 1
    && typeof value.title === "string" && value.title.trim() !== ""
    && typeof value.title_url === "string"
    && isOptionalText(value.description)
    && Array.isArray(symbols) && symbols.length >= 1 && symbols.every((s) => typeof s === "string" && s !== "")
    && isCount(value.article_count) && isCount(value.outlet_count)
    && value.outlet_count <= value.article_count
    && isTime(value.first_published_at) && isTime(value.last_published_at)
    && Array.isArray(articles) && articles.length === value.article_count && articles.every(isArticle);
}

// Enough of the shape to list the events and link their articles safely. An "ok" body with
// more events than its limit, or out of rank order, is refused rather than trimmed.
export function isInsightsEventsResponse(value: unknown): value is InsightsEventsResponse {
  if (!isObject(value)) return false;
  const { events, limit } = value;
  if (typeof value.stale !== "boolean" || typeof value.rule_version !== "string") return false;
  if (!(value.as_of === null || isTime(value.as_of))) return false;
  if (!Array.isArray(events) || !isCount(limit) || events.length > limit) return false;
  if (value.status === "unavailable") return events.length === 0;
  return value.status === "ok" && isTime(value.as_of) && events.every(isEvent);
}

// Only an http(s) link is rendered as a link; anything else leaves the headline as text.
export function safeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

export async function loadInsightsEvents(signal?: AbortSignal): Promise<InsightsEventsResponse> {
  const baseUrl = import.meta.env.VITE_API_URL?.trim();
  if (!baseUrl) throw new InsightsEventsApiError("Insights API is not configured.", null);

  // A cancelled request rejects with fetch's own AbortError, so callers can ignore it.
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/v1/insights/events`, { signal });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch (caught) {
    if (caught instanceof DOMException && caught.name === "AbortError") throw caught;
  }
  if (!response.ok) {
    const code = isObject(payload) && typeof payload.code === "string" ? payload.code : null;
    throw new InsightsEventsApiError(`Insights API returned ${response.status}`, response.status, code);
  }
  if (!isInsightsEventsResponse(payload)) {
    throw new InsightsEventsApiError("Insights API returned an invalid response.", response.status);
  }
  return payload;
}

export type InsightsEventsState =
  | { kind: "loading" }
  | { kind: "error" } // the API couldn't be reached or answered badly (AC5)
  | { kind: "unavailable" } // no run yet, or the last one is over 7 days old (AC5)
  | { kind: "empty"; asOf: string; ruleVersion: string } // the newest run found no event (AC5)
  | { kind: "events"; asOf: string; stale: boolean; ruleVersion: string; events: NewsEvent[] };

export function insightsEventsState(response: InsightsEventsResponse | null, error?: unknown): InsightsEventsState {
  if (error) return { kind: "error" };
  if (!response) return { kind: "loading" };
  if (response.status === "unavailable" || response.as_of === null) return { kind: "unavailable" };
  if (response.events.length === 0) return { kind: "empty", asOf: response.as_of, ruleVersion: response.rule_version };
  return {
    kind: "events",
    asOf: response.as_of,
    stale: response.stale,
    ruleVersion: response.rule_version,
    events: response.events,
  };
}
