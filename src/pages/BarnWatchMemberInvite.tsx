import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../api";
import { acceptMemberWatchInvite, barnWatchLivePath, declineMemberWatchInvite, previewMemberWatchInvite } from "../barn-watch/api";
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
  const [preview, setPreview] = useState<{ barnId: string; barnName: string; inviterName: string; status: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const previous = document.title;
    document.title = "Barn Watch invite · Stayblz";
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    if (!idOk || !user) return;
    const controller = new AbortController();
    void previewMemberWatchInvite(inviteId, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setPreview(next);
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : "This invite couldn't be opened.");
      });
    return () => controller.abort();
  }, [idOk, inviteId, user]);

  const accept = async () => {
    setBusy(true);
    setError("");
    try {
      const accepted = await acceptMemberWatchInvite(inviteId);
      navigate(accepted.livePath || barnWatchLivePath(accepted.barnId), { replace: true });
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
      setPreview((current) => (current ? { ...current, status: "declined" } : current));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This invite couldn't be declined.");
    } finally {
      setBusy(false);
    }
  };

  const barn = preview?.barnName || "this barn";
  const loginTo = `/login?returnTo=${encodeURIComponent(back)}`;

  return (
    <AuthLayout className="bw-invite-page">
      <section className="gx-glass bw-invite-card" aria-labelledby="bw-invite-title">
        <p className="bw-kicker">Barn Watch</p>
        {!idOk ? (
          <>
            <h1 id="bw-invite-title">This invite isn't valid</h1>
            <p className="bw-muted">Ask the barn to send a new Barn Watch invite.</p>
          </>
        ) : !user ? (
          <>
            <h1 id="bw-invite-title">You've been invited to watch a barn live</h1>
            <p className="bw-lead">Log in to accept or decline this invite.</p>
            <Link className="bw-btn" to={loginTo} state={{ destination: back }}>
              Log in
            </Link>
          </>
        ) : preview?.status === "declined" ? (
          <>
            <h1 id="bw-invite-title">Invite declined</h1>
            <p className="bw-muted">You will not get access to {barn} cameras.</p>
          </>
        ) : preview && preview.status !== "pending" && preview.status !== "accepted" ? (
          <>
            <h1 id="bw-invite-title">This invite is {preview.status}</h1>
            <p className="bw-muted">Ask the barn to send a new Barn Watch invite.</p>
          </>
        ) : (
          <>
            <h1 id="bw-invite-title">
              {preview?.inviterName || "A barn owner"} invited you to watch {barn} live
            </h1>
            <p className="bw-lead">Accept to open the live cameras, or decline if this isn't for you.</p>
            {error ? (
              <p className="bw-error-text" role="alert">
                {error}
              </p>
            ) : null}
            <div className="bw-invite-actions">
              <button type="button" className="bw-btn" disabled={busy} onClick={() => void accept()}>
                Accept
              </button>
              <button type="button" className="bw-btn-quiet" disabled={busy} onClick={() => void decline()}>
                Decline
              </button>
            </div>
          </>
        )}
      </section>
    </AuthLayout>
  );
}
