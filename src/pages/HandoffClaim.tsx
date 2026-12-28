import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import AuthLayout from "../components/auth/AuthLayout";
// Signed-out pages do not load the app shell, so pull in the glass tokens (--gx-*) and public glass styles.
import "../components/layout-glass.css";
import "../components/public-glass.css";
import { HANDOFF_TOKEN, errorMessage, handoffs, when, type HandoffPreview } from "../handoff/api";
import "../handoff/handoff.css";

/** /handoff/:token — mobile-first claim page for new and existing users. */
export default function HandoffClaim() {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const ok = HANDOFF_TOKEN.test(token);
  const [data, setData] = useState<HandoffPreview | null>(null);
  const [error, setError] = useState(ok ? "" : "This handoff link isn't valid.");
  const [busy, setBusy] = useState(false);
  const back = `/handoff/${token}`;

  useEffect(() => {
    if (!ok) return;
    let live = true;
    handoffs
      .preview(token)
      .then((d) => live && setData(d))
      .catch((err) => live && setError(errorMessage(err, "This handoff couldn't be opened.")));
    return () => {
      live = false;
    };
  }, [token, ok, user?.id]);

  async function accept() {
    setBusy(true);
    setError("");
    try {
      const r = await handoffs.accept(token);
      navigate(r.landing || "/horses-in-my-care", { replace: true });
    } catch (err) {
      setError(errorMessage(err, "This handoff couldn't be accepted. Try again."));
      setBusy(false);
    }
  }

  async function decline() {
    setBusy(true);
    try {
      await handoffs.decline(token);
      setData((d) => (d ? { ...d, status: "declined", display: { key: "declined", label: "Declined" } } : d));
    } catch (err) {
      setError(errorMessage(err, "This handoff couldn't be declined."));
    } finally {
      setBusy(false);
    }
  }

  const roleWord = data?.recipientRole === "breeding_farm" ? "breeding farm care" : "training";
  const names = data?.horses.map((h) => h.name) ?? [];
  const pending = data && data.valid && data.status === "sent";

  const body = (
      <div className="ho-claim" aria-labelledby="ho-claim-title">
        <section className="ho-card">
          {!data && !error ? <p className="ho-muted" role="status">Opening your horses…</p> : null}
          {error && !data ? (
            <>
              <h1 id="ho-claim-title">Handoff unavailable</h1>
              <p className="ho-error" role="alert">{error}</p>
            </>
          ) : null}
          {data ? (
            <>
              <span className="ho-kicker">{data.recipientRoleLabel} handoff</span>
              <h1 id="ho-claim-title">
                {data.valid
                  ? `${data.senderName} sent you ${names.length > 1 ? `${names.length} horses` : names[0] ?? "a horse"}`
                  : "This handoff was canceled"}
              </h1>
              {data.valid ? (
                <p className="ho-muted">
                  For {roleWord}
                  {data.recipientName ? ` · Hi ${data.recipientName}` : ""} · Sent {when(data.sentAt)}
                </p>
              ) : (
                <p className="ho-muted">Ask {data.senderName} to send a new link.</p>
              )}
              {data.note ? <p className="ho-note">“{data.note}”</p> : null}
              {data.horses.length ? (
                <ul className="ho-claim-horses">
                  {data.horses.map((h) => (
                    <li key={h.id}>
                      {h.photoUrl ? <img src={h.photoUrl} alt={`${h.name}`} /> : <span className="ho-thumb" aria-hidden="true" />}
                      <span>
                        <strong>{h.name}</strong>
                        <small>{[h.breed, h.sex, h.foaledYear ? `foaled ${h.foaledYear}` : "", h.sire && h.dam ? `${h.sire} x ${h.dam}` : ""].filter(Boolean).join(" · ")}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {error ? <p className="ho-error" role="alert">{error}</p> : null}

              {pending && data.isSender ? (
                <p className="ho-muted">You sent this handoff. The recipient accepts it from this link.</p>
              ) : pending && user ? (
                <div className="ho-actions ho-stack">
                  <button type="button" className="ho-btn ho-primary ho-big" disabled={busy} onClick={() => void accept()}>
                    {busy ? "Accepting…" : names.length > 1 ? `Accept ${names.length} horses` : "Accept horses"}
                  </button>
                  <p className="ho-muted">Signed in as {user.displayName}. Accepting adds {names.length > 1 ? "them" : "it"} to your account. No new account needed.</p>
                  <button type="button" className="ho-link" disabled={busy} onClick={() => void decline()}>Decline</button>
                </div>
              ) : pending ? (
                <div className="ho-actions ho-stack">
                  <Link className="ho-btn ho-primary ho-big" to="/signup" state={{ destination: back, intent: "accept horses sent to you" }}>
                    Accept horses
                  </Link>
                  <p className="ho-muted">New to Stayblz? Create a quick account and the horses are waiting for you. Already have one? Log in.</p>
                  <Link className="ho-btn" to="/login" state={{ destination: back }}>Log in</Link>
                </div>
              ) : null}

              {data.acceptedByMe ? (
                <div className="ho-actions ho-stack">
                  <span className="ho-badge is-accepted">{data.display.label}</span>
                  <Link className="ho-btn ho-primary ho-big" to="/horses-in-my-care">Open Horses in My Care</Link>
                </div>
              ) : data.acceptedByOther ? (
                <p className="ho-muted">This handoff was already accepted.</p>
              ) : data.status === "declined" ? (
                <p className="ho-muted">This handoff was declined.</p>
              ) : null}
            </>
          ) : null}
        </section>
      </div>
  );

  // Signed out: the branded Stayblz account frame (logo, theme switch, ambient glass background), like /join.
  if (!user) {
    return (
      <AuthLayout className="ho-public">
        {body}
      </AuthLayout>
    );
  }
  return (
    <div className="ho-public gx-layer">
      <main style={{ display: "contents" }}>{body}</main>
    </div>
  );
}
