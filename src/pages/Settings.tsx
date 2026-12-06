import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AppShell from "../components/AppShell";
import { clearSession, getCachedNotificationSettings, getNotificationSettings, getSessionToken, isAuthApiConfigured, logout, saveNotificationSettings, type NotificationSettings } from "../api/auth";
import { useAuthUser } from "../components/authUserContext";
import { saveOrRevert } from "../lib/notificationSettings";
import "../components/NotificationLoading.css";

type SettingsIconName = "notifications" | "profile" | "preferences" | "security" | "logout";

function SettingsIcon({ name }: { name: SettingsIconName }) {
  const paths = {
    notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    profile: <><rect x="4" y="3" width="16" height="18" rx="2" /><circle cx="12" cy="9" r="2.5" /><path d="M8 16c.9-2 7.1-2 8 0" /></>,
    preferences: <><path d="M4 7h16M4 12h16M4 17h16" /><circle cx="8" cy="7" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="10" cy="17" r="2" /></>,
    security: <><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M21 19V5a2 2 0 0 0-2-2h-5" /></>,
  }[name];

  return <span className={`settings-icon settings-icon-${name}`} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths}</svg></span>;
}

function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: () => void; label: string; disabled: boolean }) {
  return <button className={`settings-toggle ${checked ? "checked" : ""}`} type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onChange}><span /></button>;
}

const DEFAULT_SETTINGS: NotificationSettings = { confidence_score_enabled: true, earnings_alerts_enabled: true };

export default function Settings() {
  const navigate = useNavigate();
  const user = useAuthUser();
  const cachedSettings = getCachedNotificationSettings();
  const hasSession = isAuthApiConfigured() && Boolean(getSessionToken());
  const [settings, setSettings] = useState<NotificationSettings>(cachedSettings ?? DEFAULT_SETTINGS);
  const [notificationsError, setNotificationsError] = useState("");
  const [notificationsLoaded, setNotificationsLoaded] = useState(() => !hasSession || Boolean(cachedSettings));
  const [notificationsAvailable, setNotificationsAvailable] = useState(() => !hasSession || Boolean(cachedSettings));
  const [savingNotifications, setSavingNotifications] = useState(false);

  useEffect(() => {
    if (!isAuthApiConfigured() || !getSessionToken()) return;
    getNotificationSettings().then((saved) => {
      setSettings(saved);
      setNotificationsAvailable(true);
    }).catch(() => setNotificationsError("Unable to load notification settings."))
      .finally(() => setNotificationsLoaded(true));
  }, []);

  // Both switches stay disabled while a save runs, so a failed save can only undo its own change.
  const flip = (name: keyof NotificationSettings) => {
    const next = { ...settings, [name]: !settings[name] };
    setSettings(next);
    setNotificationsError("");
    setSavingNotifications(true);
    void saveOrRevert(settings, next, (body) => saveNotificationSettings(body)).then((outcome) => {
      setSettings(outcome.settings);
      setNotificationsError(outcome.error);
      setSavingNotifications(false);
    });
  };

  const handleLogout = () => {
    void logout().catch(() => undefined).finally(() => {
      clearSession();
      navigate("/login", { replace: true });
    });
  };

  return <AppShell title="Settings" hidePageHeading hideSidebarLogout>
    <div className="settings-high-fidelity">
      <section className="settings-card settings-account-card" aria-label="Account">
        <div className="settings-card-heading"><SettingsIcon name="profile" /><div><h2>Account</h2>
          <dl className="settings-account-details"><div><dt>Name</dt><dd>{user?.full_name || "—"}</dd></div><div><dt>Email</dt><dd>{user?.email || "—"}</dd></div></dl>
        </div></div>
      </section>

      <section className="settings-card settings-notifications-card">
        <div className="settings-card-heading"><SettingsIcon name="notifications" /><div><div className="settings-title-line"><h2>Notification Settings</h2></div><p>Choose the alerts you want. Your choices are saved now; sending alerts comes in a later release.</p></div></div>
        {notificationsError && <p className="settings-inline-error" role="alert">{notificationsError}</p>}
        <div className="settings-notification-content" aria-busy={!notificationsLoaded || savingNotifications}>
        {!notificationsLoaded ? <div className="notification-loading-list" role="status" aria-label="Loading notification settings">{[0, 1].map((row) => <div className="notification-loading-row" key={row}><div className="notification-loading-copy"><span className="notification-loading-line" /><span className="notification-loading-line" /></div><span className="notification-loading-switch" /></div>)}</div> : notificationsAvailable && <div className="settings-alert-list">
          <div className="settings-alert-row"><div><strong>Confidence Score</strong><span>An alert when a company's Confidence Score changes.</span></div><Toggle checked={settings.confidence_score_enabled} disabled={savingNotifications} onChange={() => flip("confidence_score_enabled")} label="Toggle confidence score alerts" /></div>
          <div className="settings-alert-row"><div><strong>Earnings Alerts</strong><span>An alert when a company reports earnings.</span></div><Toggle checked={settings.earnings_alerts_enabled} disabled={savingNotifications} onChange={() => flip("earnings_alerts_enabled")} label="Toggle earnings alerts" /></div>
        </div>}
        </div>
      </section>

      <button className="settings-card settings-action-card" type="button" onClick={() => navigate("/profile")}><div className="settings-card-heading"><SettingsIcon name="profile" /><div><h2>Your Profile</h2><p>Your name, email and sectors of interest.</p></div></div><span className="settings-action-link">View profile</span></button>
      <button className="settings-card settings-action-card" type="button" onClick={() => navigate("/setup#risk-comfort", { state: { returnToSettings: true } })}><div className="settings-card-heading"><SettingsIcon name="preferences" /><div><h2>Update Preference</h2><p>Sectors of interest and risk level.</p></div></div></button>
      <button className="settings-card settings-action-card" type="button" onClick={() => navigate("/settings/password")}><div className="settings-card-heading"><SettingsIcon name="security" /><div><div className="settings-title-line"><h2>Change your password</h2></div><p>Update the password you sign in with.</p></div></div><span className="settings-security-button">Change password</span></button>
      <section className="settings-card settings-action-card"><div className="settings-card-heading"><SettingsIcon name="preferences" /><div><h2>Privacy &amp; Terms</h2><p>What we store, where the data comes from, and why Perennial isn't financial advice.</p></div></div><span className="settings-legal-links"><Link className="settings-action-link" to="/privacy">Privacy Disclosure</Link><Link className="settings-action-link" to="/terms">Terms of Use</Link></span></section>
      <button className="settings-card settings-logout-card" type="button" onClick={handleLogout}><SettingsIcon name="logout" /><span>Log out</span></button>
    </div>
  </AppShell>;
}
