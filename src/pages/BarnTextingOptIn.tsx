import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";

const FALLBACK =
  "I agree to receive invoice and account texts from this barn through Stayblz. Message frequency varies. Message and data rates may apply. Reply STOP to opt out. Reply HELP for help. See the Stayblz Privacy Policy and Terms.";

/** Public barn-text opt-in. Reviewers and clients can agree without signing in. */
export default function BarnTextingOptIn() {
  const { token, stableId } = useParams();
  const [barn, setBarn] = useState("this barn");
  const [phone, setPhone] = useState("");
  const [consentText, setConsentText] = useState(FALLBACK);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const canSubmit = Boolean(token || stableId);

  useEffect(() => {
    const path = stableId
      ? `/api/public/barn-texting/barn/${encodeURIComponent(stableId)}`
      : token
        ? `/api/public/barn-texting/${encodeURIComponent(token)}`
        : "/api/public/barn-texting";
    api.get<{ barn?: string; phone?: string; consentText?: string }>(path)
      .then((body) => {
        if (body.barn) setBarn(body.barn);
        if (body.phone) setPhone(body.phone);
        if (body.consentText) setConsentText(body.consentText);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "This opt-in page could not be loaded."));
  }, [token, stableId]);

  async function submit() {
    if (!canSubmit || !checked || busy) return;
    setBusy(true);
    setError("");
    try {
      const path = stableId
        ? `/api/public/barn-texting/barn/${encodeURIComponent(stableId)}`
        : `/api/public/barn-texting/${encodeURIComponent(token ?? "")}`;
      await api.post(path, { phone, consentAccepted: true });
      setDone(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The opt-in could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bl-card gx-glass" style={{ maxWidth: 560, margin: "32px auto", padding: 24 }}>
      <h1>Barn invoice texts</h1>
      <p>Clients of {barn} can agree to invoice and account texts. This box starts unchecked.</p>
      <label>
        Mobile number
        <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" autoComplete="tel" />
      </label>
      <button type="button" role="checkbox" aria-checked={checked} onClick={() => setChecked((on) => !on)}>
        <span aria-hidden="true">{checked ? "☑" : "☐"}</span> {consentText}
      </button>
      <p>
        <Link to="/privacy">Privacy Policy</Link> · <Link to="/terms">Terms</Link>
      </p>
      {canSubmit ? (
        <button type="button" disabled={!checked || busy || done || !phone.trim()} onClick={() => void submit()}>
          {done ? "Opted in" : "Agree to barn texts"}
        </button>
      ) : (
        <p>A barn sends each client their own opt-in link, or clients can use the barn's public opt-in page.</p>
      )}
      {done && <p role="status">You agreed to texts from {barn}. Reply STOP to opt out. Reply HELP for help.</p>}
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
