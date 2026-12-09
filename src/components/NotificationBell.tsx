import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getAlerts, getCachedNotificationSettings, getSessionToken, isAuthApiConfigured, isRecoverySession, markAlertsSeen, type ScoreAlert } from "../api/auth";
import { alertDate, alertText, badgeLabel } from "../lib/alerts";
import "./NotificationBell.css";

const hasApiSession = () => isAuthApiConfigured() && Boolean(getSessionToken()) && !isRecoverySession();

function BellIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></svg>;
}

type PanelProps = { alerts: ScoreAlert[] | null; error: string; scoreAlertsOff: boolean; onPick: () => void };

export function NotificationPanel({ alerts, error, scoreAlertsOff, onPick }: PanelProps) {
  let body;
  if (error) body = <p className="notification-bell-empty" role="alert">{error}</p>;
  else if (alerts === null) body = <p className="notification-bell-empty" role="status">Loading notifications…</p>;
  else if (scoreAlertsOff) body = <p className="notification-bell-empty">Confidence Score alerts are off. Turn them on in Settings.</p>;
  else if (!alerts.length) body = <p className="notification-bell-empty">No alerts yet. You'll see one here when a company on your watchlist has its Confidence Score move by 5 points or more.</p>;
  else body = <ul className="notification-bell-list">{alerts.map((alert) => <li key={alert.id}>
    <Link to={`/company/${encodeURIComponent(alert.ticker)}`} onClick={onPick}>
      <strong>{alert.ticker}{alert.name ? <span> · {alert.name}</span> : null}</strong>
      <span className={`notification-bell-change ${alert.current > alert.previous ? "up" : "down"}`}>{alertText(alert)}</span>
      <time dateTime={alert.at}>{alertDate(alert)}</time>
    </Link>
  </li>)}</ul>;
  return <div className="notification-bell-panel" role="dialog" aria-label="Notifications">
    <div className="notification-bell-heading"><h2>Notifications</h2><Link to="/settings" onClick={onPick}>Settings</Link></div>
    {body}
  </div>;
}

export default function NotificationBell() {
  const [alerts, setAlerts] = useState<ScoreAlert[] | null>(hasApiSession() ? null : []);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const scoreAlertsOff = getCachedNotificationSettings()?.confidence_score_enabled === false;

  useEffect(() => {
    if (!hasApiSession()) return;
    let live = true;
    getAlerts().then((body) => {
      if (!live) return;
      setAlerts(body.alerts);
      setUnread(body.unread);
    }).catch(() => { if (live) setError("Unable to load notifications."); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const toggle = () => {
    const opening = !open;
    setOpen(opening);
    // Opening the bell reads every alert; a failed save only means the count comes back next time.
    if (opening && unread > 0) {
      setUnread(0);
      void markAlertsSeen().catch(() => undefined);
    }
  };

  const label = unread ? `Notifications, ${unread} unread` : "Notifications";
  return <div className="notification-bell" ref={root}>
    <button className="notification-bell-button" type="button" aria-label={label} aria-expanded={open} aria-haspopup="dialog" onClick={toggle}>
      <BellIcon />
      {unread > 0 && <span className="notification-bell-badge" aria-hidden="true">{badgeLabel(unread)}</span>}
    </button>
    {open && <NotificationPanel alerts={alerts} error={error} scoreAlertsOff={scoreAlertsOff} onPick={() => setOpen(false)} />}
  </div>;
}
