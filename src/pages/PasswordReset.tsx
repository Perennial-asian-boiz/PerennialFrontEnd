import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import AppShell, { Toast } from "../components/AppShell";
import { changePassword, clearSession, getSessionToken, isAuthApiConfigured } from "../api/auth";
import { passwordChangeFailure } from "../lib/passwordChange";
import PasswordRequirements from "../components/PasswordRequirements";
import { isPasswordValid, passwordRequirementsMessage } from "../lib/passwordRequirements";

type PasswordFields = { oldPassword: string; newPassword: string; confirmPassword: string };

export default function PasswordReset() {
  const navigate = useNavigate();
  const [fields, setFields] = useState<PasswordFields>({ oldPassword: "", newPassword: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [isComplete, setIsComplete] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newPasswordFocused, setNewPasswordFocused] = useState(false);

  const updateField = (field: keyof PasswordFields, value: string) => {
    setFields((current) => ({ ...current, [field]: value }));
    setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!fields.oldPassword || !fields.newPassword || !fields.confirmPassword) {
      setError("All password fields are required.");
      return;
    }
    if (!isPasswordValid(fields.newPassword)) {
      setError(passwordRequirementsMessage());
      return;
    }
    if (fields.newPassword !== fields.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError("");
    if (!isAuthApiConfigured() || !getSessionToken()) {
      setError("Your session is not available. Please sign in again.");
      return;
    }
    setIsSaving(true);
    try {
      await changePassword(fields.oldPassword, fields.newPassword);
      clearSession();
      setIsComplete(true);
      setShowToast(true);
    } catch (caught) {
      const failure = passwordChangeFailure(caught);
      if (failure.kind === "sign_in_again") {
        navigate("/login", { replace: true, state: { notice: failure.notice } });
        clearSession();
        return;
      }
      setError(failure.message);
    } finally {
      setIsSaving(false);
    }
  };

  return <AppShell title="Settings" hidePageHeading>
    <div className="password-reset-shell">
      {!isComplete ? <section className="password-reset-card"><h1>Change Password</h1><form className="password-reset-form" noValidate onSubmit={handleSubmit}>
        <div className="form-field"><label htmlFor="old-password">Old Password</label><input id="old-password" type="password" value={fields.oldPassword} onChange={(event) => updateField("oldPassword", event.target.value)} placeholder="Enter your old password" aria-invalid={Boolean(error)} /></div>
        <div className="form-field password-field-with-popover"><label htmlFor="new-password">New Password</label><div className="password-input-anchor"><input id="new-password" type="password" value={fields.newPassword} onChange={(event) => updateField("newPassword", event.target.value)} onFocus={() => setNewPasswordFocused(true)} onBlur={() => setNewPasswordFocused(false)} placeholder="Enter your new password" minLength={8} maxLength={200} aria-invalid={Boolean(error)} aria-describedby={newPasswordFocused ? "password-requirements" : undefined} /><PasswordRequirements password={fields.newPassword} visible={newPasswordFocused} /></div></div>
        <div className="form-field"><label htmlFor="confirm-new-password">Confirm Password</label><input id="confirm-new-password" type="password" value={fields.confirmPassword} onChange={(event) => updateField("confirmPassword", event.target.value)} placeholder="Re-enter your password" aria-invalid={Boolean(error)} /></div>
        {error && <p className="password-reset-error" role="alert">{error}</p>}
        <div className="password-reset-actions"><button className="btn-secondary" type="button" onClick={() => navigate("/settings")}>Cancel</button><button className="btn-primary" type="submit" disabled={isSaving}>{isSaving ? "Saving..." : "Confirm"}</button></div>
      </form></section> : <section className="password-success-card"><h1>Password changed successfully</h1><button className="btn-primary" type="button" onClick={() => navigate("/login", { replace: true })}>Back</button></section>}
    </div>
    {showToast && <Toast type="success" message="Password changed successfully" onDone={() => setShowToast(false)} />}
  </AppShell>;
}
