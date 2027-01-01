import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../auth";
import PasskeySettings from "../../components/account/PasskeySettings";
import TwoStepSettings from "../../components/account/TwoStepSettings";
import ViewAsSettings from "../../components/account/ViewAsSettings";
import AccountHeader from "./AccountNav";
import DeleteAccount from "./DeleteAccount";
import PasswordField from "../../components/PasswordField";
import { passwordRules } from "../../components/auth/inbox";
import { useConfirm } from "../../components/ui/Confirm";

function ChangePassword() {
  const { acceptUser } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post("/api/auth/password", { password, confirmPassword: confirm });
      // Changing the password ends every session, including this one.
      acceptUser(null);
      // After the app's own "please log in" redirect, which would replace this message with "come back to Security".
      window.setTimeout(() => navigate("/login", { replace: true, state: { passwordChanged: true } }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The password could not be changed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel account-profile acct-section" aria-labelledby="password-title">
      <h2 id="password-title">Password</h2>
      <p>Pick one you don't use anywhere else. Saving it signs you out on every device, this one too.</p>
      <form className="acct-form-grid acct-password" onSubmit={submit}>
        <PasswordField
          label="New password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby="acct-password-rules"
          required
        />
        <ul className="acct-rules" id="acct-password-rules" aria-label="Password needs">
          {passwordRules(password).map((rule) => (
            <li key={rule.label} className={rule.ok ? "is-ok" : undefined}>
              <span aria-hidden="true">{rule.ok ? "✓" : "•"}</span> {rule.label}
            </li>
          ))}
        </ul>
        <PasswordField
          label="Confirm new password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="acct-actions">
          <button className="btn btn-quiet" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </button>
        </div>
      </form>
    </section>
  );
}

function Devices() {
  const confirm = useConfirm();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function everywhere() {
    if (busy) return;
    const sure = await confirm({
      title: "Sign out on every device?",
      message: "Every phone, tablet and computer signed in to this account is signed out, including this one.",
      confirmLabel: "Sign out everywhere",
      tone: "danger",
    });
    if (!sure) return;
    setBusy(true);
    setError("");
    try {
      await logout(true);
      navigate("/login", { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Signing out could not be confirmed.");
      setBusy(false);
    }
  }
  return (
    <section className="panel account-profile acct-section acct-danger" aria-labelledby="devices-title">
      <h2 id="devices-title">Signed-in devices</h2>
      <p>
        Logging out normally only signs out this device. If you used Stayblz on a shared computer or think someone else
        is signed in, sign out everywhere.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="acct-actions">
        <button type="button" className="btn btn-quiet" onClick={() => void everywhere()} disabled={busy}>
          {busy ? "Signing out…" : "Sign out of all devices"}
        </button>
      </div>
    </section>
  );
}

export default function AccountSecurity() {
  return (
    <>
      <AccountHeader title="Security" intro="Your password, device sign-in, 2-step login and signed-in devices." />
      <div className="acct-sections">
        <TwoStepSettings />
        <PasskeySettings />
        <ChangePassword />
        <Devices />
        <DeleteAccount compact />
        <ViewAsSettings />
      </div>
    </>
  );
}
