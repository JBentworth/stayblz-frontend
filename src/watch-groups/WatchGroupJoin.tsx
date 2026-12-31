import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import { ApiError } from "../api";
import { watchGroupsApi } from "./api";
import "./watch-groups.css";

export default function WatchGroupJoin() {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [preview, setPreview] = useState<{ valid: boolean; groupName?: string; invitedBy?: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void watchGroupsApi.preview(token, controller.signal).then(setPreview).catch(() => setPreview({ valid: false }));
    return () => controller.abort();
  }, [token]);

  return (
    <div className="wg-page">
      <section className="gx-glass wg-card">
        <p className="wg-kicker">Horse watch group</p>
        <h1>{preview?.valid ? preview.groupName : "Invite"}</h1>
        {preview == null ? <p className="wg-note">Checking this invite…</p> : null}
        {preview && !preview.valid ? <p className="wg-error">That invite is not valid.</p> : null}
        {preview?.valid ? <p className="wg-note">{preview.invitedBy} invited you to this private group.</p> : null}
        {error ? <p className="wg-error">{error}</p> : null}
        {!user && preview?.valid ? (
          <Link className="btn-primary" to={`/login?returnTo=${encodeURIComponent(`/watch-groups/join/${token}`)}`}>Sign in to join</Link>
        ) : null}
        {user && preview?.valid ? (
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void watchGroupsApi.join(token).then((answer) => navigate(`/watch-groups/${answer.groupId}`)).catch((err: unknown) => {
                setError(err instanceof ApiError ? err.message : "Could not join that group.");
              }).finally(() => setBusy(false));
            }}
          >
            {busy ? "Joining…" : "Join group"}
          </button>
        ) : null}
      </section>
    </div>
  );
}
