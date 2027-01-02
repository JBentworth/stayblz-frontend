import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { acceptWatchInvite, barnWatchLivePath, previewWatchInvite } from "../barn-watch/api";
import type { WatchInvitePreview } from "../barn-watch/types";
import { writeViewerBarn } from "../barn-watch/viewerBarn";
import { useAuth } from "../auth";
import AuthLayout from "../components/auth/AuthLayout";
import "../barn-watch/barn-watch.css";

const TOKEN = /^[A-Za-z0-9._~-]{8,160}$/;

export default function BarnWatchInvite() {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const tokenOk = TOKEN.test(token);
  const back = `/barn-watch/invite/${token}`;
  const [preview, setPreview] = useState<WatchInvitePreview | null>(
    tokenOk ? null : { valid: false, barnId: "", barnName: "", inviterName: "", status: "expired", cameraId: "" },
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"declined" | "">("");

  useEffect(() => {
    const previous = document.title;
    document.title = "Barn Watch invite · Stayblz";
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    if (!tokenOk) return;
    const controller = new AbortController();
    void previewWatchInvite(token, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setPreview(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPreview({ valid: true, barnId: "", barnName: "this barn", inviterName: "", status: "pending", cameraId: "" });
      });
    return () => controller.abort();
  }, [token, tokenOk]);

  const barn = preview?.barnName || "this barn";
  const pending = preview?.status === "pending";
  const accepted = preview?.status === "accepted";
  const signupTo = `/signup?returnTo=${encodeURIComponent(back)}`;
  const loginTo = `/login?returnTo=${encodeURIComponent(back)}`;

  const accept = async () => {
    setBusy(true);
    setError("");
    try {
      const acceptedInvite = await acceptWatchInvite(token);
      writeViewerBarn({ barnId: acceptedInvite.barnId || preview?.barnId || "", barnName: barn });
      const livePath = acceptedInvite.livePath || barnWatchLivePath(acceptedInvite.barnId || preview?.barnId || "");
      navigate(livePath, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This invite couldn't be accepted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout className="bw-invite-page">
      <section className="gx-glass bw-invite-card" aria-labelledby="bw-invite-title">
        <p className="bw-kicker">Barn Watch</p>
        {!tokenOk || preview?.valid === false ? (
          <>
            <h1 id="bw-invite-title">This invite link isn't valid</h1>
            <p className="bw-muted">Ask the barn to send a new Barn Watch invite.</p>
          </>
        ) : done === "declined" ? (
          <>
            <h1 id="bw-invite-title">Invite declined</h1>
            <p className="bw-muted">You won't get cameras for {barn}.</p>
          </>
        ) : preview == null ? (
          <>
            <h1 id="bw-invite-title">Opening your invite…</h1>
            <p className="bw-muted" role="status">
              Loading…
            </p>
          </>
        ) : accepted ? (
          <>
            <h1 id="bw-invite-title">You can watch {barn}</h1>
            <p className="bw-lead">These cameras are on Barn Watch for this barn only.</p>
            {user ? (
              <Link className="bw-btn" to={barnWatchLivePath(preview.barnId)}>
                Open cameras
              </Link>
            ) : (
              <Link className="bw-btn" to={loginTo} state={{ destination: back }}>
                Log in
              </Link>
            )}
          </>
        ) : !pending && preview.status !== "pending" ? (
          <>
            <h1 id="bw-invite-title">This invite isn't open</h1>
            <p className="bw-muted">Ask the barn to send a new Barn Watch invite.</p>
          </>
        ) : (
          <>
            <h1 id="bw-invite-title">You've been invited to watch {barn} live on Stayblz</h1>
            <p className="bw-lead">
              {user
                ? "Accept to see this barn's cameras on Barn Watch. Nothing else in the barn opens."
                : "Sign up or log in to accept or decline this invite."}
            </p>
            {error ? (
              <p className="bw-error-text" role="alert">
                {error}
              </p>
            ) : null}
            {user ? (
              <div className="bw-invite-actions">
                <button type="button" className="bw-btn" disabled={busy} onClick={() => void accept()}>
                  {busy ? "Saving…" : "Accept"}
                </button>
                <button type="button" className="bw-btn-quiet" disabled={busy} onClick={() => setDone("declined")}>
                  Decline
                </button>
              </div>
            ) : (
              <div className="bw-invite-actions">
                <Link className="bw-btn" to={signupTo} state={{ destination: back, intent: "watch this barn live" }}>
                  Sign up
                </Link>
                <Link className="bw-btn-quiet" to={loginTo} state={{ destination: back }}>
                  Log in
                </Link>
              </div>
            )}
          </>
        )}
      </section>
    </AuthLayout>
  );
}
