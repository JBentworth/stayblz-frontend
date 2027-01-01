import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { acceptWatchInvite, barnWatchLivePath, previewWatchInvite } from "../barn-watch/api";
import type { WatchInvitePreview } from "../barn-watch/types";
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

  useEffect(() => {
    if (!user || !preview?.valid) return;
    let gone = false;
    void acceptWatchInvite(token)
      .then((accepted) => {
        if (gone) return;
        const livePath = accepted.livePath || barnWatchLivePath(accepted.barnId || preview.barnId);
        navigate(livePath, { replace: true });
      })
      .catch((caught) => {
        if (!gone) setError(caught instanceof Error ? caught.message : "This invite couldn't be opened.");
      });
    return () => {
      gone = true;
    };
  }, [user, preview, token, navigate]);

  const barn = preview?.barnName || "this barn";
  const signupTo = `/signup?returnTo=${encodeURIComponent(back)}`;
  const loginTo = `/login?returnTo=${encodeURIComponent(back)}`;

  return (
    <AuthLayout className="bw-invite-page">
      <section className="gx-glass bw-invite-card" aria-labelledby="bw-invite-title">
        <p className="bw-kicker">Barn Watch</p>
        {!tokenOk || preview?.valid === false ? (
          <>
            <h1 id="bw-invite-title">This invite link isn't valid</h1>
            <p className="bw-muted">Ask the barn to send a new Barn Watch invite.</p>
          </>
        ) : (
          <>
            <h1 id="bw-invite-title">You've been invited to watch {barn} live on Stayblz</h1>
            <p className="bw-lead">Sign up or log in to open the live barn cameras.</p>
            {preview == null ? <p className="bw-muted" role="status">Opening your invite…</p> : null}
            {error ? (
              <p className="bw-error-text" role="alert">
                {error}
              </p>
            ) : null}
            {user ? (
              <p className="bw-muted" role="status">
                Opening Barn Watch…
              </p>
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
