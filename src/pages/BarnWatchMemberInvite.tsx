import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../api";
import { acceptMemberWatchInvite, barnWatchLivePath, declineMemberWatchInvite, previewMemberWatchInvite } from "../barn-watch/api";
import type { WatchMemberInvitePreview } from "../barn-watch/types";
import { writeViewerBarn } from "../barn-watch/viewerBarn";
import { useAuth } from "../auth";
import AuthLayout from "../components/auth/AuthLayout";
import "../barn-watch/barn-watch.css";

const INVITE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function BarnWatchMemberInvite() {
  const { inviteId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const idOk = INVITE_ID.test(inviteId);
  const back = `/barn-watch/invite/member/${inviteId}`;
  const [preview, setPreview] = useState<WatchMemberInvitePreview | null>(null);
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
    if (!user || !idOk) return;
    const controller = new AbortController();
    void previewMemberWatchInvite(inviteId, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setPreview(next);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setPreview({ id: inviteId, barnId: "", barnName: "this barn", inviterName: "", status: "expired" });
        setError(caught instanceof ApiError ? caught.message : "This invite couldn't be opened.");
      });
    return () => controller.abort();
  }, [user, inviteId, idOk]);

  const barn = preview?.barnName || "this barn";
  const pending = preview?.status === "pending";
  const accepted = preview?.status === "accepted";
  const signupTo = `/signup?returnTo=${encodeURIComponent(back)}`;
  const loginTo = `/login?returnTo=${encodeURIComponent(back)}`;

  const accept = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await acceptMemberWatchInvite(inviteId);
      writeViewerBarn({ barnId: result.barnId || preview?.barnId || "", barnName: barn });
      const livePath = result.livePath || barnWatchLivePath(result.barnId || preview?.barnId || "");
      navigate(livePath, { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This invite couldn't be accepted.");
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    setBusy(true);
    setError("");
    try {
      await declineMemberWatchInvite(inviteId);
      setDone("declined");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This invite couldn't be declined.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout className="bw-invite-page">
      <section className="gx-glass bw-invite-card" aria-labelledby="bw-member-invite-title">
        <p className="bw-kicker">Barn Watch</p>
        {!idOk ? (
          <>
            <h1 id="bw-member-invite-title">This invite isn't valid</h1>
            <p className="bw-muted">Ask the barn to send a new Barn Watch invite.</p>
          </>
        ) : !user ? (
          <>
            <h1 id="bw-member-invite-title">You've been invited to watch a barn live on Stayblz</h1>
            <p className="bw-lead">Log in to accept or decline this invite.</p>
            <div className="bw-invite-actions">
              <Link className="bw-btn" to={signupTo} state={{ destination: back, intent: "watch this barn live" }}>
                Sign up
              </Link>
              <Link className="bw-btn-quiet" to={loginTo} state={{ destination: back }}>
                Log in
              </Link>
            </div>
          </>
        ) : done === "declined" ? (
          <>
            <h1 id="bw-member-invite-title">Invite declined</h1>
            <p className="bw-muted">You won't get cameras for {barn}.</p>
          </>
        ) : preview == null ? (
          <>
            <h1 id="bw-member-invite-title">Opening your invite…</h1>
            <p className="bw-muted" role="status">
              Loading…
            </p>
          </>
        ) : accepted ? (
          <>
            <h1 id="bw-member-invite-title">You can watch {barn}</h1>
            <p className="bw-lead">These cameras are on Barn Watch for this barn only.</p>
            <Link className="bw-btn" to={barnWatchLivePath(preview.barnId)}>
              Open cameras
            </Link>
          </>
        ) : !pending ? (
          <>
            <h1 id="bw-member-invite-title">This invite isn't open</h1>
            <p className="bw-muted">Ask the barn to send a new Barn Watch invite.</p>
          </>
        ) : (
          <>
            <h1 id="bw-member-invite-title">
              {preview.inviterName || "The barn"} invited you to watch {barn} cameras
            </h1>
            <p className="bw-lead">Accept to see this barn's cameras on Barn Watch. Nothing else in the barn opens.</p>
            {error ? (
              <p className="bw-error-text" role="alert">
                {error}
              </p>
            ) : null}
            <div className="bw-invite-actions">
              <button type="button" className="bw-btn" disabled={busy} onClick={() => void accept()}>
                {busy ? "Saving…" : "Accept"}
              </button>
              <button type="button" className="bw-btn-quiet" disabled={busy} onClick={() => void decline()}>
                Decline
              </button>
            </div>
          </>
        )}
        {error && preview && !pending ? (
          <p className="bw-error-text" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </AuthLayout>
  );
}
