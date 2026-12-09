import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import RiskComfort from "../components/RiskComfort";
import { topics, type OnboardingPreferences, type RiskLevel } from "../data";
import { getCachedPreferences, getPreferences, getSessionToken, isAuthApiConfigured, savePreferences } from "../api/auth";

import "./Setup.css";

export default function Setup() {
  const navigate = useNavigate();
  const location = useLocation();
  const isSetupPreview = location.pathname === "/setup-preview";
  const previewPreferences = isSetupPreview ? location.state as OnboardingPreferences | null : null;
  const [selected, setSelected] = useState<string[]>(() => previewPreferences?.sectors ?? getCachedPreferences()?.sectors ?? []);
  const [risk, setRisk] = useState<RiskLevel | "">(() => previewPreferences?.risk ?? getCachedPreferences()?.risk_level ?? "");
  const [preferencesLoading, setPreferencesLoading] = useState(() => !isSetupPreview && isAuthApiConfigured() && Boolean(getSessionToken()) && !getCachedPreferences());
  const [isSaving, setIsSaving] = useState(false);
  const [apiError, setApiError] = useState("");
  const edited = useRef({ sectors: false, risk: false });
  const isEditing = Boolean(location.state?.returnToSettings);
  const canContinue = !preferencesLoading && selected.length > 0 && Boolean(risk);

  useEffect(() => {
    if (isSetupPreview || !isAuthApiConfigured() || !getSessionToken()) return;
    let active = true;
    getPreferences().then((preferences) => {
      if (!active) return;
      // A slow refresh must not replace choices made since this page opened.
      if (!edited.current.sectors) setSelected(preferences.sectors);
      if (!edited.current.risk) setRisk(preferences.risk_level ?? "");
    }).catch(() => {
      if (active) setApiError("Unable to load your saved preferences.");
    }).finally(() => {
      if (active) setPreferencesLoading(false);
    });
    return () => { active = false; };
  }, [isSetupPreview]);

  useEffect(() => {
    if (location.hash === "#risk-comfort") {
      document.getElementById("risk-comfort")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [location.hash]);

  const toggleSector = (topic: string) => {
    edited.current.sectors = true;
    setSelected((current) => current.includes(topic) ? current.filter((item) => item !== topic) : [...current, topic]);
  };

  const changeRisk = (value: RiskLevel) => {
    edited.current.risk = true;
    setRisk(value);
  };

  const handleContinue = async () => {
    setApiError("");
    setIsSaving(true);
    try {
      if (isSetupPreview) {
        navigate("/dashboard-preview", { state: { sectors: selected, risk } });
        return;
      }
      if (isAuthApiConfigured() && getSessionToken()) {
        await savePreferences({ sectors: selected, risk_level: risk || null });
      }
      navigate("/confirmation", { state: { sectors: selected, risk } });
    } catch {
      setApiError("Unable to save your preferences. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSkip = async () => {
    if (isSetupPreview) { navigate("/dashboard-preview", { state: previewPreferences }); return; }
    if (isEditing) { navigate("/settings"); return; }
    setApiError("");
    setIsSaving(true);
    try {
      if (isAuthApiConfigured() && getSessionToken()) {
        await savePreferences({ sectors: [], risk_level: null });
      }
      navigate("/");
    } catch {
      setApiError("Unable to clear your preferences. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return <div className="onboarding-page setup-page"><main className="setup-panel" aria-busy={preferencesLoading}><section><h1>What Interests You</h1><p className="setup-section-copy">Select the industries you want to follow:</p><div className="interest-grid">{preferencesLoading ? topics.map((topic) => <span className="interest-option-skeleton loading-bar" key={topic} />) : topics.map((topic) => <button key={topic} type="button" className={`interest-option ${selected.includes(topic) ? "selected" : ""}`} aria-pressed={selected.includes(topic)} onClick={() => toggleSector(topic)}>{topic}</button>)}</div></section><section className="risk-section" id="risk-comfort"><h2>Risk Comfort</h2><p className="setup-section-copy">Choose your investment style:</p>{preferencesLoading ? <div className="risk-loading-skeleton" aria-hidden="true"><span className="loading-bar" /><div>{[0, 1, 2].map((item) => <span className="loading-bar" key={item} />)}</div></div> : <RiskComfort value={risk} onChange={changeRisk} />}</section></main>{apiError && <p className="auth-error setup-api-error" role="alert">{apiError}</p>}<div className="onboarding-actions"><button className="onboarding-skip" type="button" onClick={handleSkip} disabled={isSaving || preferencesLoading}>{isEditing ? "Cancel" : "Skip for now"}</button><button className="btn-primary onboarding-continue" type="button" disabled={!canContinue || isSaving} onClick={handleContinue}>{isSaving ? "Saving..." : isSetupPreview ? "Continue to Dashboard" : "Continue to Confirmation"}</button></div></div>;
}
