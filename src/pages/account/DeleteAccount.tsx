import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, api } from "../../api";
import { clearAccountMemory } from "../../accountMemory";
import {
  DELETE_CONFIRM,
  DELETED_ITEMS,
  KEPT_ITEMS,
  deletionErrorMessage,
  DELETION_PREVIEW_TIMEOUT_MS,
  horseKeepReason,
  readDeletionPreview,
  type DeletionPreview,
} from "../../account/deletion";
import { useAuth } from "../../auth";
import PasswordField from "../../components/PasswordField";
import { clearAccountDrafts } from "../../components/ui/useDraft";
import { useFeatures } from "../../features/flags";

function newIdempotencyKey() {
  try {
    return crypto.randomUUID();
  } catch {
    return `del-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

/** Account settings: preview, confirm, reauth, then close this signed-in account. Hidden unless accountDeletion is on. */
export default function DeleteAccount({ compact = false }: { compact?: boolean }) {
  const flags = useFeatures();
  const { user, acceptUser, logout } = useAuth();
  const navigate = useNavigate();
  const sending = useRef(false);
  const idempotency = useRef(newIdempotencyKey());
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needRecentSignIn, setNeedRecentSignIn] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);

  const needsPassword = !user?.passwordSetupRequired;
  const superadmin = (user?.platformRole ?? user?.role) === "superadmin";

  useEffect(() => {
    if (!flags.accountDeletion) return;
    let live = true;
    setPreview(null);
    setLoadError("");
    api
      .get<unknown>("/api/me/deletion", { timeoutMs: DELETION_PREVIEW_TIMEOUT_MS, cache: "no-store" })
      .then((body) => {
        if (!live) return;
        const next = readDeletionPreview(body);
        if (!next) {
          setLoadError("The deletion preview could not be read. Nothing was deleted.");
          return;
        }
        setPreview(next);
      })
      .catch((caught) => {
        if (!live) return;
        const code = caught instanceof ApiError ? caught.code : undefined;
        const timedOut = code === "timeout";
        setLoadError(
          timedOut
            ? "The deletion preview took too long. Nothing was deleted."
            : deletionErrorMessage(code, caught instanceof Error ? caught.message : "The deletion preview could not be loaded."),
        );
      });
    return () => {
      live = false;
    };
  }, [flags.accountDeletion, previewAttempt]);

  if (!flags.accountDeletion) return null;

  async function signInAgain() {
    try {
      await logout();
    } catch {
      acceptUser(null);
    }
    navigate("/login", { replace: true, state: { destination: "/account/delete" } });
  }

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (sending.current || busy) return;
    if (typed !== DELETE_CONFIRM) {
      setError("Type DELETE to confirm.");
      return;
    }
    if (preview?.blockers.length) {
      setError(preview.blockers[0].message);
      return;
    }
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const body: { confirm: string; password?: string } = { confirm: DELETE_CONFIRM };
      if (password.trim()) body.password = password;
      await api.post("/api/me/deletion", body, { headers: { "Idempotency-Key": idempotency.current } });
      clearAccountDrafts(user?.id);
      clearAccountMemory();
      try {
        sessionStorage.setItem("stayblz.accountDeleted", "1");
      } catch {
        /* The login notice is optional if storage is blocked. */
      }
      acceptUser(null);
      navigate("/login", { replace: true, state: { accountDeleted: true } });
    } catch (caught) {
      sending.current = false;
      const code = caught instanceof ApiError ? caught.code : undefined;
      if (code === "reauth_required") setNeedRecentSignIn(true);
      setError(deletionErrorMessage(code, caught instanceof Error ? caught.message : "The account could not be deleted."));
      setBusy(false);
    }
  }

  const blocked = !!preview?.blockers.length;
  const confirmReady = typed === DELETE_CONFIRM && !blocked && !superadmin;

  return (
    <section className="panel account-profile acct-section acct-danger" aria-labelledby="delete-title" id="delete-account">
      <h2 id="delete-title">Delete account</h2>
      <p>This closes your Stayblz account. It cannot be undone. Review what is deleted and what is kept, then confirm.</p>
      {superadmin && (
        <p className="form-error" role="alert">
          A superadmin account cannot be deleted from the app. Ask another superadmin.
        </p>
      )}
      {loadError && (
        <p className="form-error" role="alert">
          {loadError}{" "}
          <button type="button" className="btn btn-quiet" onClick={() => setPreviewAttempt((n) => n + 1)}>
            Try again
          </button>
        </p>
      )}
      {!preview && !loadError && <p role="status">Loading what deletion will change…</p>}
      {preview && (
        <>
          <div className="del-preview">
            <div>
              <h3>What will be deleted</h3>
              <ul>
                {DELETED_ITEMS.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3>What is kept</h3>
              <ul>
                {KEPT_ITEMS.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          {preview.subscriptions.length > 0 && (
            <p>
              {preview.subscriptions.length === 1 ? "Your Stayblz plan" : "Your Stayblz plans"} will be canceled immediately so this
              account is not charged again.
            </p>
          )}
          {preview.sharedStables.length > 0 && (
            <div>
              <h3>Shared barns</h3>
              <ul>
                {preview.sharedStables.map((barn) => (
                  <li key={barn.id}>
                    {barn.name}
                    {barn.successorRole ? ` passes to a remaining ${barn.successorRole}` : " stays with this closed account if it has no other members"}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.horsesKeptForOthers.length > 0 && (
            <div>
              <h3>Horses that stay</h3>
              <ul>
                {preview.horsesKeptForOthers.map((horse) => (
                  <li key={horse.id}>
                    {horse.name} {horseKeepReason(horse.reason)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.blockers.length > 0 && (
            <div role="alert">
              <h3>Deletion is blocked</h3>
              <ul>
                {preview.blockers.map((blocker) => (
                  <li key={blocker.code}>{blocker.message}</li>
                ))}
              </ul>
            </div>
          )}
          <form className="acct-form-grid" onSubmit={(event) => void remove(event)}>
            <label className="del-confirm">
              <span>Type DELETE to confirm</span>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-label="Type DELETE to confirm"
              />
            </label>
            {needsPassword ? (
              <PasswordField
                label="Current password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            ) : (
              <p>This account uses Google sign-in or a passkey. If you signed in more than 15 minutes ago, sign in again, then delete the account.</p>
            )}
            <p>
              Enter the current password, or confirm with a sign-in from the last {preview.reauth.recentSessionMinutes} minutes. Google sign-in and
              passkey users can sign in again if that window has passed.
            </p>
            {(needRecentSignIn || !needsPassword) && (
              <button type="button" className="btn btn-quiet" onClick={() => void signInAgain()} disabled={busy}>
                Sign in again to confirm
              </button>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="del-bar">
              {!compact && (
                <Link className="btn btn-quiet" to="/account/security">
                  Back to Security
                </Link>
              )}
              <button type="submit" className="btn btn-primary" disabled={!confirmReady || busy || !!loadError}>
                {busy ? "Deleting…" : "Delete account"}
              </button>
            </div>
          </form>
        </>
      )}
      <p>
        Public steps: <Link to="/delete-account">Delete account</Link>
      </p>
    </section>
  );
}
