import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import AuthForm from "../components/auth/AuthForm";
import { allowedDestination } from "../authDestination";
import { fetchInvitePreview, joinRef, JOIN_START, rememberJoinRef, type InvitePreview } from "../invite/memberInvite";
import InviteSheet from "../invite/InviteSheet";
import InviteLanding from "../invite/InviteLanding";
import { readEmailInvite } from "../invite/emailInvites";
import { useFeatureGate } from "../features/flags";
import "../invite/invite.css";

const BULLETS = [
  "Free live racing on Stayblz TV",
  "Horse & track alerts",
  "Barn Office for owners & trainers",
];

/**
 * /join?ref=<member id>: the warm member-invite landing page. Signed out, it shows who invited you and the
 * existing signup card (email, Google), keeping ref and utm_* on the address so signup records them.
 * After signup the new member lands on /join/start.
 */
export default function Join() {
  const location = useLocation();
  const emailInvite = readEmailInvite(location.search);
  const gate = useFeatureGate();
  if (emailInvite && !gate.settled) {
    return (
      <AuthLayout className="mi-join-page">
        <p className="mi-free" role="status">Opening your invite…</p>
      </AuthLayout>
    );
  }
  if (emailInvite && gate.flags.invitesByEmail) return <InviteLanding invite={emailInvite} signedIn={false} />;
  return <MemberJoin />;
}

function MemberJoin() {
  const location = useLocation();
  const ref = joinRef(location.search);
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [preview, setPreview] = useState<InvitePreview | null>(ref ? null : { valid: false });

  useEffect(() => {
    rememberJoinRef(ref);
  }, [ref]);

  useEffect(() => {
    if (!ref) {
      setPreview({ valid: false });
      return;
    }
    const controller = new AbortController();
    setPreview(null);
    void fetchInvitePreview(ref, controller.signal).then((answer) => {
      if (!controller.signal.aborted) setPreview(answer);
    });
    return () => controller.abort();
  }, [ref]);

  const inviter = preview && preview.valid ? preview : null;
  const horses = inviter?.horses ?? [];

  return (
    <AuthLayout className="mi-join-page">
      <div className="mi-join" data-testid="join-page">
        <section className="mi-join-intro" aria-labelledby="join-title">
          <p className="mi-kicker">You're invited</p>
          <h1 id="join-title">{inviter ? `${inviter.displayName} invited you to Stayblz` : "Join Stayblz"}</h1>
          {inviter?.roleLabel && <p className="mi-role">{inviter.roleLabel} on Stayblz</p>}
          <ul className="mi-bullets">
            {BULLETS.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {horses.length > 0 && (
            <div className="mi-inviter-horses">
              <p className="mi-label">Horses from {inviter!.displayName}</p>
              <ul>
                {horses.map((horse) => (
                  <li key={horse.id}>{horse.name}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="mi-free">Free to join. No card needed.</p>
        </section>
        <div className="mi-join-form au-panel">
          <AuthForm
            mode={mode}
            destination={mode === "signup" ? JOIN_START : "/dashboard"}
            intent=""
            onModeChange={(next) => setMode(next)}
          />
        </div>
      </div>
    </AuthLayout>
  );
}

/** Signed in and opening /join: don't trap them. */
export function JoinSignedIn() {
  const location = useLocation();
  const emailInvite = readEmailInvite(location.search);
  const gate = useFeatureGate();
  const state = location.state as { destination?: unknown } | null;
  const next = allowedDestination(state?.destination) ? (state!.destination as string) : "/dashboard";
  const [inviteOpen, setInviteOpen] = useState(false);
  if (emailInvite && !gate.settled) {
    return (
      <AuthLayout className="mi-join-page">
        <p className="mi-free" role="status">Opening your invite…</p>
      </AuthLayout>
    );
  }
  if (emailInvite && gate.flags.invitesByEmail) return <InviteLanding invite={emailInvite} signedIn={true} />;
  return (
    <AuthLayout className="mi-join-page">
      <section className="au-solo gx-glass mi-already" aria-labelledby="join-title" data-testid="join-signed-in">
        <p className="mi-kicker">Member invite</p>
        <h1 id="join-title">You're already signed in</h1>
        <p className="au-lede">Invite a friend from here, or from the Invite button in your Stayblz menu.</p>
        <div className="au-actions">
          <button type="button" className="au-submit" onClick={() => setInviteOpen(true)}>
            Invite
          </button>
          <Link className="au-submit" to={next === "/dashboard" ? "/dashboard" : next}>
            Go to Dashboard
          </Link>
          <Link className="au-back" to="/tv">
            Watch Stayblz TV
          </Link>
        </div>
      </section>
      {inviteOpen && <InviteSheet onClose={() => setInviteOpen(false)} />}
    </AuthLayout>
  );
}
