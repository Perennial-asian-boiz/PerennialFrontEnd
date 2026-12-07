import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AppShell, { Toast } from "../components/AppShell";
import { useWatchlist } from "../components/watchlistStore";
import { topics, type OnboardingPreferences, type Quote, type RiskLevel } from "../data";
import { getDashboardSections, type DashboardBucket } from "../dashboardData";
import { emptyPublishedDashboardPayload, loadPublishedDashboardPayload } from "../api/publishedWatchlist";
import { getCachedPreferences, getPreferences, getSessionToken, isAuthApiConfigured } from "../api/auth";
import { loadDashboardPayload } from "../api/dashboard";
import PriceCell from "../components/PriceCell";
import SignalCell from "../components/SignalCell";
import { priceFootnote } from "../lib/priceFormat";
import { formatNextMarketOpen, loadMarketStatus, type MarketStatus } from "../marketStatus";
import "./Dashboard.css";

export default function Dashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const isDashboardPreview = location.pathname === "/dashboard-preview";
  const previewPreferences = isDashboardPreview ? location.state as OnboardingPreferences | null : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const [expandedSections, setExpandedSections] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<"success" | "error" | null>(null);
  const apiConfigured = Boolean(import.meta.env.VITE_API_URL?.trim());
  const [payload, setPayload] = useState(emptyPublishedDashboardPayload);
  const [dashboardLoading, setDashboardLoading] = useState(apiConfigured);
  const [dashboardUnavailable, setDashboardUnavailable] = useState(!apiConfigured);
  const [marketStatus, setMarketStatus] = useState<MarketStatus | null>(null);
  // Licensed closes by ticker from the dashboard API (decision 119), in one request; null while loading.
  const [quotes, setQuotes] = useState<Map<string, Quote> | null>(null);
  const [selectedSectors, setSelectedSectors] = useState<string[]>(() => previewPreferences?.sectors ?? (isDashboardPreview ? topics : getCachedPreferences()?.sectors ?? []));
  const [selectedRisk, setSelectedRisk] = useState<RiskLevel | "" | null>(() => previewPreferences?.risk ?? getCachedPreferences()?.risk_level ?? null);
  const [preferencesLoading, setPreferencesLoading] = useState(() => (
    !isDashboardPreview && isAuthApiConfigured() && Boolean(getSessionToken()) && !getCachedPreferences()
  ));
  const { isWatched, add, loading: watchlistLoading } = useWatchlist();
  const bucket: DashboardBucket = searchParams.get("view") === "popular_stable" ? "popular_stable" : "affordable_growing";
  const selectView = (nextBucket: DashboardBucket) => {
    const next = new URLSearchParams(searchParams);
    if (nextBucket === "popular_stable") next.set("view", nextBucket);
    else next.delete("view");
    setSearchParams(next, { replace: true, state: location.state });
  };
  const sections = getDashboardSections(payload, selectedSectors, bucket, selectedRisk);
  const quoteFor = (ticker: string) => quotes ? quotes.get(ticker) ?? null : undefined;
  const toggleSection = (sectionKey: string) => {
    setExpandedSections((current) => {
      const next = new Set(current);
      if (next.has(sectionKey)) next.delete(sectionKey);
      else next.add(sectionKey);
      return next;
    });
  };
  useEffect(() => {
    const controller = new AbortController();
    loadPublishedDashboardPayload(controller.signal).then((nextPayload) => {
      setPayload(nextPayload);
      setDashboardUnavailable(!apiConfigured);
      setDashboardLoading(false);
    }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (apiConfigured) {
        setPayload(emptyPublishedDashboardPayload);
        setDashboardUnavailable(true);
      }
      setDashboardLoading(false);
    });
    loadDashboardPayload(controller.signal).then((prices) => {
      const found = [...prices.affordable_growing, ...prices.popular_stable]
        .flatMap((company) => company.quote ? [[company.ticker, company.quote] as const] : []);
      setQuotes(new Map(found));
    }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setQuotes(new Map());
    });
    const refreshMarketStatus = () => {
      loadMarketStatus(controller.signal).then(setMarketStatus).catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setMarketStatus(null);
      });
    };
    refreshMarketStatus();
    let preferenceRequest = 0;
    const loadPreferences = () => {
      const request = ++preferenceRequest;
      if (isDashboardPreview) {
        setSelectedSectors(previewPreferences?.sectors ?? topics);
        setSelectedRisk(previewPreferences?.risk ?? getCachedPreferences()?.risk_level ?? null);
        setPreferencesLoading(false);
        return;
      }
      if (!isAuthApiConfigured() || !getSessionToken()) {
        setSelectedSectors([]);
        setSelectedRisk(null);
        setPreferencesLoading(false);
        return;
      }
      const cachedPreferences = getCachedPreferences();
      if (cachedPreferences) {
        setSelectedSectors(cachedPreferences.sectors);
        setSelectedRisk(cachedPreferences.risk_level);
      }
      else setPreferencesLoading(true);
      getPreferences().then((preferences) => {
        if (request !== preferenceRequest) return;
        setSelectedSectors(preferences.sectors);
        setSelectedRisk(preferences.risk_level);
      }).catch(() => {
        if (request !== preferenceRequest) return;
        if (!cachedPreferences) {
          setSelectedSectors([]);
          setSelectedRisk(null);
        }
      }).finally(() => {
        if (request === preferenceRequest) setPreferencesLoading(false);
      });
    };
    loadPreferences();
    window.addEventListener("perennial-auth-changed", loadPreferences);
    window.addEventListener("perennial-preferences-changed", loadPreferences);
    const timer = window.setInterval(refreshMarketStatus, 30_000);
    return () => {
      controller.abort();
      preferenceRequest++;
      window.clearInterval(timer);
      window.removeEventListener("perennial-auth-changed", loadPreferences);
      window.removeEventListener("perennial-preferences-changed", loadPreferences);
    };
  }, [apiConfigured, isDashboardPreview, previewPreferences]);
  const companyRoute = isDashboardPreview ? "/company-preview/" : "/company/";
  return <AppShell className="dashboard-shell" title="Market Health" subtitle="Curated market opportunities and sector trend monitors." headerActions={<div className="segmented"><button className={bucket === "affordable_growing" ? "selected" : ""} aria-pressed={bucket === "affordable_growing"} onClick={() => selectView("affordable_growing")}>Affordable &amp; Growing</button><button className={bucket === "popular_stable" ? "selected" : ""} aria-pressed={bucket === "popular_stable"} onClick={() => selectView("popular_stable")}>Popular &amp; Stable</button></div>}>
    <div className="market-toolbar"><div className={`market-status ${marketStatus ? (marketStatus.is_open ? "market-status-open" : "market-status-closed") : ""}`} aria-live="polite"><span><span className="market-status-dot" aria-hidden="true" /> {marketStatus?.label ?? "—"} · {marketStatus?.exchange ?? "—"}</span>{marketStatus && <small>Next open: {formatNextMarketOpen(marketStatus.next_open)} · {marketStatus.note}</small>}</div></div>
    {preferencesLoading ? <div className="market-sections" role="status" aria-label="Loading your selected sectors">{[0, 1, 2].map((key) => <section className="market-section market-skeleton-section" key={key}><div className="market-section-heading"><span className="loading-bar loading-sector" /><span className="loading-bar loading-action" /></div>{[0, 1, 2].map((row) => <div className="market-skeleton-row" key={row}><span className="loading-bar loading-company" /><span className="loading-bar loading-metric" /><span className="loading-bar loading-metric" /><span className="loading-bar loading-action" /></div>)}</section>)}</div> : selectedSectors.length === 0 ? <p className="auth-muted-line" role="status">No sectors selected. Choose sectors in setup to see companies here.</p> : <div className="market-sections">{sections.map((section) => {
      const sectionKey = `${bucket}:${section.name}`;
      const isExpanded = expandedSections.has(sectionKey);
      const visibleItems = isExpanded ? section.items : section.items.slice(0, 10);
      const hasMoreItems = section.items.length > 10;
      const footnote = priceFootnote(visibleItems.flatMap((company) => quotes?.get(company.ticker) ?? []));
      return <section className="market-section" key={section.name}>
        <div className="market-section-heading">
          <span className="sector-pill">{section.name}</span>
          <button className="view-all" type="button" aria-expanded={isExpanded} disabled={!hasMoreItems} onClick={() => toggleSection(sectionKey)}>{isExpanded ? "Show less ↑" : "View all →"}</button>
        </div>
        <div className="table-wrap"><table className="market-table" aria-busy={dashboardLoading}>
          <colgroup><col className="market-company-column" /><col className="market-signal-column" /><col className="market-price-column" /><col className="market-action-column" /></colgroup>
          <thead><tr><th scope="col">Company / ticker</th><th scope="col">Signal status</th><th scope="col">Price</th><th scope="col"><span className="market-action-label">Action</span></th></tr></thead>
          <tbody>{section.items.length === 0 ? dashboardLoading ? [0, 1, 2].map((key) => <tr className="market-skeleton-row" key={key} aria-hidden="true"><td><span className="loading-bar loading-company" /><span className="loading-bar loading-subline" /></td><td><span className="loading-bar loading-metric" /></td><td><span className="loading-bar loading-metric" /></td><td><span className="loading-bar loading-action" /></td></tr>) : <tr><td><strong>—</strong><small>{selectedRisk ? "No companies match your preferences in this sector." : "No companies in this sector right now"}</small></td><td>—</td><td>—</td><td><span className="watch-placeholder" aria-hidden="true" /></td></tr> : visibleItems.map((company) => {
            return <tr className="market-company-row" key={company.ticker} data-rank={company.rank} onClick={() => navigate(`${companyRoute}${encodeURIComponent(company.ticker)}`)}>
              <td><button className="market-company-link" type="button" onClick={(event) => { event.stopPropagation(); navigate(`${companyRoute}${encodeURIComponent(company.ticker)}`); }} aria-label={`View ${company.name} (${company.ticker}) details`}><strong>{company.name}</strong><small>{company.ticker}</small></button></td>
              <td><SignalCell quote={quoteFor(company.ticker)} /></td>
              <td><PriceCell quote={quoteFor(company.ticker)} /></td>
              <td><span className="watch-action">{watchlistLoading || isWatched(company.ticker) ? <span className="watch-placeholder" aria-hidden="true" /> : <button className="watch-button" onClick={(event) => { event.stopPropagation(); add(company.ticker).then(() => setToast("success"), () => setToast("error")); }}>＋ Watchlist</button>}</span></td>
            </tr>;
          })}</tbody>
        </table></div>
        {footnote && <p className="price-footnote">{footnote}</p>}
        {dashboardUnavailable && <p className="auth-muted-line" role="status">Backend data will appear here when the API is available.</p>}
      </section>;
    })}</div>}
    {toast && <Toast type={toast} message={toast === "success" ? "Successfully added to your Watchlist" : "Couldn't add to your Watchlist. Nothing was saved."} onDone={() => setToast(null)} />}
  </AppShell>;
}
