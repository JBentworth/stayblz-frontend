import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, apiRaw } from "../../api";
import { useAuth } from "../../auth";
import { useFeatures } from "../../features/flags";

/** Settings > Account > Delete account. Hidden unless FEATURE_ACCOUNT_DELETION is on. */
export default function DeleteAccount() {
  const flags = useFeatures();
  const { acceptUser } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!flags.accountDeletion) return null;

  async function remove() {
    if (busy || typed !== "DELETE") return;
    setBusy(true);
    setError("");
    try {
      await apiRaw("/api/me", { method: "DELETE" });
      acceptUser(null);
      navigate("/login", { replace: true, state: { deleted: true } });
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 404) {
        setError("Account deletion isn't available yet. Nothing was deleted.");
      } else {
        setError(caught instanceof Error ? caught.message : "The account could not be deleted.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel account-profile acct-section acct-danger" aria-labelledby="delete-title">
      <h2 id="delete-title">Delete account</h2>
      {step === 1 ? (
        <>
          <p>Deleting your Stayblz account removes:</p>
          <ul>
            <li>Your profile, sign-in, and sessions on every device</li>
            <li>Posts, messages, and marketplace listings you created</li>
            <li>Horses and records stored on your account</li>
          </ul>
          <p>This cannot be undone. Stable records other people own are not deleted.</p>
          <div className="del-bar">
            <button type="button" className="btn btn-primary" onClick={() => setStep(2)}>Continue</button>
          </div>
        </>
      ) : (
        <>
          <p>Type DELETE to confirm. Your account is removed only after this step.</p>
          <label className="del-confirm">
            <span>Confirmation</span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" aria-label="Type DELETE to confirm" />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="del-bar">
            <button type="button" className="btn btn-quiet" onClick={() => { setStep(1); setTyped(""); setError(""); }}>Back</button>
            <button type="button" className="btn btn-primary" disabled={typed !== "DELETE" || busy} onClick={() => void remove()}>
              {busy ? "Deleting…" : "Delete account"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
