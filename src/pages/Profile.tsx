import { useEffect, useState } from "react";
import AppShell from "../components/AppShell";
import { confirmationSectorLabels } from "../data";
import { getCachedPreferences, getPreferences, getSessionToken, isAuthApiConfigured } from "../api/auth";
import { useAuthUser } from "../components/authUserContext";

// Notification switches live on Settings only (S4-06).
export default function Profile() {
  const user = useAuthUser();
  const cachedPreferences = getCachedPreferences();
  const hasSession = isAuthApiConfigured() && Boolean(getSessionToken());
  const [sectors, setSectors] = useState<string[]>(cachedPreferences?.sectors ?? []);
  const [sectorsLoading, setSectorsLoading] = useState(() => hasSession && !cachedPreferences);

  useEffect(() => {
    if (!isAuthApiConfigured() || !getSessionToken()) return;
    getPreferences().then((preferences) => setSectors(preferences.sectors)).catch(() => setSectors([])).finally(() => setSectorsLoading(false));
  }, []);

  return <AppShell title="Your Profile" hidePageHeading>
    <div className="profile-high-fidelity">
      <section className={`profile-identity-card ${!sectorsLoading && sectors.length === 0 ? "profile-no-sectors" : ""}`}>
        <h1>{user?.full_name || user?.email || "Account"}</h1>
        <p>{user?.email}</p>
        {sectorsLoading ? <div className="profile-sector-loading" role="status" aria-label="Loading your sectors">{[0, 1, 2].map((item) => <span className="loading-bar" key={item} />)}</div> : sectors.length > 0 && <div className="profile-sector-summary"><strong>Sector:</strong>{sectors.map((sector) => <span key={sector}>{confirmationSectorLabels[sector] ?? sector}</span>)}</div>}
      </section>
    </div>
  </AppShell>;
}
