import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { clearSession, logout } from "../api/auth";
import { useAuthUser } from "./authUserContext";
import { useWatchlist } from "./watchlistStore";
import CompanySearch from "./CompanySearch";

type IconName = "dashboard" | "watchlist" | "insight" | "setting" | "logout";

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactElement> = {
    dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    watchlist: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    insight: <><path d="m4 16 6-6 4 4 7-7" /><path d="M15 7h6v6" /></>,
    setting: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z" /><circle cx="12" cy="12" r="3" /></>,
    logout: <><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M21 19V5a2 2 0 0 0-2-2h-5" /></>,
  };
  return <svg className="nav-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

const navItems = [["dashboard", "Dashboard", "/"], ["watchlist", "Watchlist", "/watchlist"], ["insight", "Insight", "/insights"], ["setting", "Setting", "/settings"]] as const;

export function PerennialLogo() {
  return <div className="perennial-logo"><img src="/perennial-logo.svg" alt="" aria-hidden="true" /><span>PERENNIAL</span></div>;
}

type AppShellProps = { className?: string; children: ReactNode; title: string; subtitle?: string; headerActions?: ReactNode; hidePageHeading?: boolean; hideSidebarLogout?: boolean };

export default function AppShell({ className = "", children, title, subtitle, headerActions, hidePageHeading = false, hideSidebarLogout = false }: AppShellProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (location.pathname.startsWith("/company/") || location.pathname.startsWith("/company-preview/")) {
      // Desktop scrolls main; phone/tablet scroll the document. A new company
      // must start at its heading in either layout, including ticker changes.
      mainRef.current?.scrollTo({ top: 0, left: 0, behavior: "instant" });
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [location.pathname]);
  const isLocalPreview = location.pathname === "/dashboard-preview"
    || location.pathname === "/insights-preview"
    || location.pathname.startsWith("/company-preview/");
  const homePath = isLocalPreview ? "/dashboard-preview" : "/";
  const user = useAuthUser();
  const { isWatched } = useWatchlist();
  const profileName = user?.full_name.trim() || user?.email || "Account";
  const nameParts = profileName.split(/\s+/);
  const initials = (nameParts.length > 1
    ? `${nameParts[0][0]}${nameParts[nameParts.length - 1][0]}`
    : profileName.slice(0, 2)).toUpperCase();
  const handleLogout = () => {
    void logout().catch(() => undefined).finally(() => {
      clearSession();
      navigate("/login", { replace: true });
    });
  };

  return (
    <div className={`app-shell ${className}`.trim()}>
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="brand" onClick={() => navigate(homePath)} role="button" tabIndex={0}><PerennialLogo /></div>
        <div className="sidebar-label">Explore</div>
        <nav className="sidebar-nav">{navItems.map(([icon, label, path]) => { const to = path === "/" ? homePath : isLocalPreview && path === "/insights" ? "/insights-preview" : path; return <NavLink key={path} to={to} end={path === "/"} onClick={() => setOpen(false)} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}><span className="nav-icon"><Icon name={icon} /></span>{label}</NavLink>; })}</nav>
        {!hideSidebarLogout && <div className="sidebar-footer"><button className="nav-link sidebar-logout" onClick={handleLogout}><span className="nav-icon"><Icon name="logout" /></span>Logout</button></div>}
      </aside>
      {open && <button className="mobile-overlay" onClick={() => setOpen(false)} aria-label="Close menu" />}
      <main className="main-area" ref={mainRef}>
        <header className="topbar"><button className="menu-button" onClick={() => setOpen(true)} aria-label="Open menu">☰</button><div className="topbar-actions"><CompanySearch isWatched={isWatched} /><button className="profile-chip" onClick={() => navigate("/profile")}><span className="profile-avatar">{initials}</span><span className="profile-copy"><strong>{profileName}</strong><small>{user?.is_verified ? "Verified Investor" : "Investor"}</small></span><span className="profile-chevron">⌄</span></button></div></header>
        <div className="page-content">{!hidePageHeading && <div className="page-heading"><div className="page-heading-copy"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{headerActions}</div>}{children}</div>
      </main>
    </div>
  );
}

export function AuthShell({ children, className = "" }: { children: ReactNode; className?: string }) { return <div className={`auth-shell ${className}`.trim()}><div className="auth-brand"><PerennialLogo /></div>{children}<p className="auth-footer">© 2026 Perennial · Built for better-informed decisions · <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link></p></div>; }

export function ScoreRing({ score, label }: { score: number; label?: string }) { return <div className="score-ring" style={{ "--score": `${score * 3.6}deg` } as CSSProperties}><div><strong>{label ?? score}</strong><span>/ 100</span></div></div>; }

export function CompanyBadge({ company }: { company: { name: string; ticker: string } }) { return <div className="company-badge"><span className={`company-logo logo-${company.ticker.toLowerCase()}`}>{company.ticker.slice(0, 1)}</span><span><strong>{company.name}</strong><small>{company.ticker}</small></span></div>; }

export function TrashIcon() {
  return <svg className="trash-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></svg>;
}

export type ToastAction = { label: string; onAction: () => void };

/** `duration` is how long the toast (and its action, such as S3-06's Undo) stays up. */
export function Toast({ type, message, onDone, duration = 3600, action }: { type: "success" | "error"; message: string; onDone: () => void; duration?: number; action?: ToastAction }) {
  useEffect(() => { const timer = window.setTimeout(onDone, duration); return () => window.clearTimeout(timer); }, [onDone, duration]);
  return <div className={`toast toast-${type}`} role={type === "error" ? "alert" : "status"}><span className="toast-icon">{type === "success" ? "✓" : "!"}</span><strong>{message}</strong>{action && <button className="toast-action" type="button" onClick={action.onAction}>{action.label}</button>}</div>;
}
