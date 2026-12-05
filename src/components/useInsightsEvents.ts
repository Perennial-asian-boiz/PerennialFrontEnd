import { useCallback, useEffect, useState } from "react";
import { insightsEventsState, loadInsightsEvents, type InsightsEventsResponse, type InsightsEventsState } from "../api/insightsEvents";

// GET /v1/insights/events (S4-01): one request per page visit and per retry. A result for an
// earlier attempt is stale and shows as loading instead.
export function useInsightsEvents(): { state: InsightsEventsState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; response: InsightsEventsResponse | null; error: unknown }>({
    attempt: -1, response: null, error: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    loadInsightsEvents(controller.signal).then((response) => {
      setResult({ attempt, response, error: null });
    }).catch((caught: unknown) => {
      if (caught instanceof DOMException && caught.name === "AbortError") return;
      setResult({ attempt, response: null, error: caught });
    });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const current = result.attempt === attempt;
  return { state: insightsEventsState(current ? result.response : null, current ? result.error : null), retry };
}
