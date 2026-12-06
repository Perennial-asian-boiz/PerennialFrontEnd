// GET /v1/securities/{symbol}/fair-value (decision 123): Perennial's own fair value range per
// share, estimated from SEC filings. Contract: the backend's docs/technical-specs/API.md.
// A known ticker always answers 200: "ok" with a low/base/high range, or "unavailable" with a
// reason and no range. Bodies that don't match the contract exactly are refused.

export const FAIR_VALUE_METHODS = ["dcf", "book_value"] as const;
export const FAIR_VALUE_POSITIONS = ["below", "in", "above"] as const;
export const SHARE_BASES = ["current", "diluted"] as const;

export type FairValueMethod = (typeof FAIR_VALUE_METHODS)[number];
export type FairValuePosition = (typeof FAIR_VALUE_POSITIONS)[number];
export type ShareBasis = (typeof SHARE_BASES)[number];

export type FairValueInputs = {
  revenue: number | null;
  fcf_margin: number | null;
  free_cash_flow: number | null;
  stock_based_compensation: number | null;
  growth_rate: number | null;
  cash: number | null;
  debt: number | null;
  book_value_per_share: number | null;
  return_on_equity: number | null;
  shares: number | null;
  share_basis: ShareBasis | null;
  assumed_zero: string[];
};

export type FairValueScenario = { name: string; growth_multiplier: number; discount_rate: number };

export type FairValueAssumptions = {
  years: number;
  terminal_growth: number;
  growth_cap: number;
  margin_years: number;
  roe_years: number;
  scenarios: FairValueScenario[];
};

type FairValueCommon = {
  api_version: string;
  symbol: string;
  model_version: string | null;
  method: FairValueMethod | null;
  as_of: string | null;
  currency: string | null;
  low: number | null;
  base: number | null;
  high: number | null;
  position: FairValuePosition | null;
  price_as_of: string | null;
  inputs: FairValueInputs | null;
  assumptions: FairValueAssumptions | null;
};

export type FairValueOk = FairValueCommon & {
  status: "ok";
  reason?: null;
  method: FairValueMethod;
  as_of: string;
  currency: string;
  low: number;
  base: number;
  high: number;
};

export type FairValueUnavailable = FairValueCommon & {
  status: "unavailable";
  // One of the model's reasons, or "not_valued" when no row is stored yet. Kept as a string so a
  // reason added later still renders (with a general line) instead of hiding the card.
  reason: string;
  low: null;
  base: null;
  high: null;
  position: null;
};

export type FairValueResponse = FairValueOk | FairValueUnavailable;

export class FairValueApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = "FairValueApiError";
    this.status = status;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNumberOrNull(value: unknown): value is number | null {
  return value === null || isNumber(value);
}

function isTextOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isOneOfOrNull<T extends string>(value: unknown, allowed: readonly T[]): value is T | null {
  return value === null || (typeof value === "string" && (allowed as readonly string[]).includes(value));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isDateOrNull(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && DATE.test(value));
}

const INPUT_NUMBERS = [
  "revenue", "fcf_margin", "free_cash_flow", "stock_based_compensation", "growth_rate", "cash", "debt",
  "book_value_per_share", "return_on_equity", "shares",
] as const;

export function isFairValueInputs(value: unknown): value is FairValueInputs {
  return isObject(value)
    && INPUT_NUMBERS.every((key) => isNumberOrNull(value[key]))
    && isOneOfOrNull(value.share_basis, SHARE_BASES)
    && Array.isArray(value.assumed_zero) && value.assumed_zero.every((item) => typeof item === "string");
}

function isScenario(value: unknown): value is FairValueScenario {
  return isObject(value) && typeof value.name === "string"
    && isNumber(value.growth_multiplier) && isNumber(value.discount_rate);
}

export function isFairValueAssumptions(value: unknown): value is FairValueAssumptions {
  return isObject(value)
    && (["years", "terminal_growth", "growth_cap", "margin_years", "roe_years"] as const).every((key) => isNumber(value[key]))
    && Array.isArray(value.scenarios) && value.scenarios.every(isScenario);
}

export function isFairValueResponse(value: unknown): value is FairValueResponse {
  if (!isObject(value)) return false;
  if (typeof value.api_version !== "string" || typeof value.symbol !== "string") return false;
  if (!isTextOrNull(value.model_version) || !isTextOrNull(value.currency)) return false;
  if (!isDateOrNull(value.as_of) || !isDateOrNull(value.price_as_of)) return false;
  if (!isOneOfOrNull(value.method, FAIR_VALUE_METHODS) || !isOneOfOrNull(value.position, FAIR_VALUE_POSITIONS)) return false;
  if (![value.low, value.base, value.high].every(isNumberOrNull)) return false;
  if (value.inputs !== null && !isFairValueInputs(value.inputs)) return false;
  if (value.assumptions !== null && !isFairValueAssumptions(value.assumptions)) return false;

  if (value.status === "unavailable") {
    // No range may ride along with an unavailable body, so the page never shows a stray number.
    return typeof value.reason === "string" && value.reason !== ""
      && value.low === null && value.base === null && value.high === null && value.position === null;
  }
  // An "ok" body carries a positive, ordered range with its method, year and currency.
  return value.status === "ok" && (value.reason === undefined || value.reason === null)
    && value.method !== null && value.as_of !== null && typeof value.currency === "string"
    && isNumber(value.low) && isNumber(value.base) && isNumber(value.high)
    && value.low > 0 && value.low <= value.base && value.base <= value.high;
}

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { response: FairValueResponse; cachedAt: number }>();
const pending = new Map<string, Promise<FairValueResponse>>();

function waitForRequest<T>(request: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return request;
  if (signal.aborted) return Promise.reject(new DOMException("The request was aborted.", "AbortError"));

  return new Promise((resolve, reject) => {
    const abort = () => {
      signal.removeEventListener("abort", abort);
      reject(new DOMException("The request was aborted.", "AbortError"));
    };
    signal.addEventListener("abort", abort, { once: true });
    request.then((result) => {
      signal.removeEventListener("abort", abort);
      resolve(result);
    }, (error: unknown) => {
      signal.removeEventListener("abort", abort);
      reject(error);
    });
  });
}

export async function loadFairValue(symbol: string, signal?: AbortSignal): Promise<FairValueResponse> {
  const baseUrl = import.meta.env.VITE_API_URL?.trim();
  if (!baseUrl) throw new FairValueApiError("Fair value API is not configured.", null);

  const normalizedSymbol = symbol.trim().toUpperCase();
  const url = `${baseUrl.replace(/\/$/, "")}/v1/securities/${encodeURIComponent(normalizedSymbol)}/fair-value`;
  if (signal?.aborted) throw new DOMException("The request was aborted.", "AbortError");

  const cached = cache.get(url);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) return cached.response;

  let request = pending.get(url);
  if (!request) {
    request = fetch(url).then(async (response) => {
      let payload: unknown;
      try {
        payload = await response.json();
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") throw error;
        payload = null;
      }
      if (!response.ok) throw new FairValueApiError(`Fair value API returned ${response.status}`, response.status);
      if (!isFairValueResponse(payload)) throw new FairValueApiError("Fair value API returned an invalid response.", response.status);
      cache.set(url, { response: payload, cachedAt: Date.now() });
      return payload;
    }).finally(() => pending.delete(url));
    pending.set(url, request);
  }

  return waitForRequest(request, signal);
}
