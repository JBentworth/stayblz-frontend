import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthForm from "../components/auth/AuthForm";
import AuthLayout from "../components/auth/AuthLayout";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { useWorkspace } from "../workspace";
import { horseImageUrl } from "../components/community/api";
import {
  clearPendingEmailInvite,
  emailInvitePath,
  fetchHorseInvitePreview,
  inviteErrorText,
  rememberPendingEmailInvite,
  shareLabel,
  type EmailInviteRef,
  type HorseInvitePreview,
} from "./emailInvites";
import "./email-invites.css";
import "./invite.css";

type BarnInviteCard = { stableId: string; stableName: string; role: string; invitedBy: string | null };

const BARN_BENEFITS = [
  "See the barn's horses, updates and team messages",
  "Work with the same records as the rest of the team",
  "Free to join. No card needed.",
];
const HORSE_BENEFITS = [
  "See the same horse, photos, races and updates as the other owners",
  "Co-owners can edit details; the lead owner can ask for approval first",
  "Free to join. No card needed.",
];

export default function InviteLanding({ invite, signedIn }: { invite: EmailInviteRef; signedIn: boolean }) {
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [horsePreview, setHorsePreview] = useState<HorseInvitePreview | null>(invite.kind === "horse" ? null : { valid: false });
  const [barnCard, setBarnCard] = useState<BarnInviteCard | null>(null);
  const [photo, setPhoto] = useState("");
  const destination = emailInvitePath(invite);

  useEffect(() => {
    rememberPendingEmailInvite(invite);
  }, [invite.kind, invite.token]);

  useEffect(() => {
    if (invite.kind !== "horse") return;
    const controller = new AbortController();
    setHorsePreview(null);
    void fetchHorseInvitePreview(invite.token, controller.signal).then((answer) => {
      if (!controller.signal.aborted) setHorsePreview(answer);
    });
    return () => controller.abort();
  }, [invite.kind, invite.token]);

  useEffect(() => {
    if (invite.kind !== "horse" || !horsePreview || !horsePreview.valid || !horsePreview.horse.id) return;
    const controller = new AbortController();
    api
      .get<unknown>(`/api/public/horses/${encodeURIComponent(horsePreview.horse.id)}/share`, { signal: controller.signal, background: true })
      .then((body) => {
        if (controller.signal.aborted || !body || typeof body !== "object") return;
        const root = body as Record<string, unknown>;
        const horse = (root.horse && typeof root.horse === "object" ? root.horse : root) as Record<string, unknown>;
        const cover = typeof horse.coverImageId === "string" ? horse.coverImageId : "";
        const url = typeof horse.photoUrl === "string" ? horse.photoUrl : cover ? horseImageUrl(cover) : "";
        if (url) setPhoto(url);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [horsePreview, invite.kind]);

  useEffect(() => {
    if (!signedIn || invite.kind !== "barn") return;
    const controller = new AbortController();
    api
      .get<{ invitations: BarnInviteCard[] }>("/api/workspaces/my-invitations", { signal: controller.signal, background: true })
      .then((body) => {
        if (controller.signal.aborted) return;
        const list = Array.isArray(body.invitations) ? body.invitations : [];
        if (list.length === 1) setBarnCard(list[0]);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [signedIn, invite.kind]);

  const horse = horsePreview && horsePreview.valid ? horsePreview : null;
  const expired = invite.kind === "horse" && horsePreview !== null && !horsePreview.valid;
  const title =
    invite.kind === "horse"
      ? horse
        ? `${horse.invitedBy} invited you to co-own ${horse.horse.name}`
        : "You're invited to co-own a horse"
      : barnCard
        ? `${barnCard.invitedBy || "A barn owner"} invited you to join ${barnCard.stableName}`
        : "You're invited to join a barn on Stayblz";

  if (expired) {
    return (
      <AuthLayout className="mi-join-page">
        <section className="gx-glass ei-state" data-testid="invite-expired">
          <p className="ei-kicker">Invitation</p>
          <h1>This invite link isn't valid or has expired</h1>
          <p className="ei-muted">Ask the person who invited you to send a new one. Invite links last seven days.</p>
          <Link className="ei-btn" to="/login">
            Log in
          </Link>
        </section>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout className="mi-join-page">
      <div className="ei-landing" data-testid="invite-landing">
        <section className="ei-hero" aria-labelledby="invite-title">
          <p className="ei-kicker">{invite.kind === "horse" ? "Co-owner invitation" : "Barn invitation"}</p>
          <h1 id="invite-title">{title}</h1>
          {invite.kind === "horse" && horsePreview === null ? (
            <p className="ei-muted" role="status">
              Opening your invite…
            </p>
          ) : (
            <div className="ei-subject">
              {photo ? (
                <img className="ei-photo" src={photo} alt="" />
              ) : (
                <span className="ei-photo-fallback" aria-hidden="true">
                  {invite.kind === "horse" ? horse?.horse.name.slice(0, 1) || "H" : barnCard?.stableName.slice(0, 1) || "B"}
                </span>
              )}
              <span>
                <strong>{invite.kind === "horse" ? horse?.horse.name || "This horse" : barnCard?.stableName || "A Stayblz barn"}</strong>
                <small>
                  {invite.kind === "horse"
                    ? [horse?.horse.breed, horse?.shareBps ? `${shareLabel(horse.shareBps)} share` : ""].filter(Boolean).join(" · ") || "Co-ownership"
                    : barnCard
                      ? `${barnCard.role} on the team`
                      : "Barn team"}
                </small>
              </span>
            </div>
          )}
          <ul className="ei-benefits">
            {(invite.kind === "horse" ? HORSE_BENEFITS : BARN_BENEFITS).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
        <div className="ei-card au-panel">
          {signedIn ? (
            <SignedInAccept invite={invite} horseId={horse?.horse.id ?? ""} ready={invite.kind === "barn" || !!horse} />
          ) : (
            <AuthForm mode={mode} destination={destination} intent="" onModeChange={(next) => setMode(next)} />
          )}
        </div>
      </div>
    </AuthLayout>
  );
}

function SignedInAccept({ invite, horseId, ready }: { invite: EmailInviteRef; horseId: string; ready: boolean }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { reload, select } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [state, setState] = useState<"ready" | "wrong" | "used" | "joining">("ready");
  const destination = emailInvitePath(invite);

  useEffect(() => {
    if (!ready || state !== "ready") return;
    void accept();
    // Accept once when the signed-in landing is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, invite.token]);

  async function accept() {
    if (busy) return;
    setBusy(true);
    setError("");
    setState("joining");
    try {
      if (invite.kind === "horse") {
        const answer = await api.post<{ horse?: { id: string } }>("/api/community/horse-owner-invites/accept", { token: invite.token });
        clearPendingEmailInvite();
        const id = answer.horse?.id || horseId;
        navigate(id ? `/community/horses/${id}` : "/account/horses", { replace: true });
        return;
      }
      const answer = await api.post<{ stableId?: string }>("/api/workspaces/accept-invitation", { token: invite.token });
      clearPendingEmailInvite();
      const list = await reload();
      const joined = answer.stableId || list.find((stable) => stable.id === answer.stableId)?.id || "";
      if (joined) select(joined);
      navigate("/workspace", { replace: true });
    } catch (reason) {
      const message = inviteErrorText(reason, "This invitation couldn't be accepted.");
      setError(message);
      if (reason instanceof ApiError && reason.status === 409) setState("used");
      else if (reason instanceof ApiError && (reason.code === "invalid_invitation" || reason.status === 400)) setState("wrong");
      else setState("ready");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ei-state" data-testid="invite-accept">
      {state === "joining" || busy ? (
        <p role="status">Accepting your invitation…</p>
      ) : state === "wrong" ? (
        <>
          <h2>This invite can't be accepted with this account</h2>
          <p className="ei-muted">
            {error || "This invitation is expired, already used, or addressed to a different email."} You're signed in as{" "}
            {user?.email || user?.displayName || "another account"}.
          </p>
          <button type="button" className="ei-btn" onClick={() => void logout().then(() => navigate(destination, { replace: true }))}>
            Sign in with another account
          </button>
        </>
      ) : state === "used" ? (
        <>
          <h2>This invitation was already used</h2>
          <Link className="ei-btn" to={invite.kind === "horse" ? "/account/horses" : "/workspace"}>
            Continue
          </Link>
        </>
      ) : (
        <>
          {error && (
            <p className="ei-error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="ei-btn" disabled={busy || !ready} onClick={() => void accept()}>
            Accept invitation
          </button>
        </>
      )}
    </section>
  );
}
