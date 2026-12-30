import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import {
  useWorkspace,
  useStableApi,
  type Stable,
  type Teammate,
} from "../workspace";
import StableExitDialog from "../components/StableExitDialog";
import AvatarFace from "../components/account/AvatarFace";
import { useConfirm } from "../components/ui/Confirm";
import "../components/stable-glass.css";
import { fmtDate } from "../appTime";
import { useFeatures } from "../features/flags";
import BarnEmailInvite from "../invite/BarnEmailInvite";
import type { BarnInvitation } from "../invite/emailInvites";

const ROLE_LABEL: Record<Stable["role"], string> = {
  owner: "Owner",
  manager: "Manager",
  member: "Member",
};
const initialsOf = (name?: string) =>
  (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase() || "?";
const memberEmail = (member: Teammate) =>
  typeof member.email === "string" && member.email.trim() ? member.email.trim() : "";
export default function Stables() {
  const { user } = useAuth();
  const {
    active,
    stables,
    loading,
    error: loadError,
    reload,
    select,
  } = useWorkspace();
  const stableId = active?.id ?? stables[0]?.id ?? "";
  const stableRole = active?.role ?? stables[0]?.role;
  const stableApi = useStableApi();
  const confirm = useConfirm();
  const activeId = useRef(active?.id);
  activeId.current = active?.id;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [token, setToken] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("invite") ?? "",
  );
  const [members, setMembers] = useState<Teammate[]>([]);
  const [invites, setInvites] = useState<BarnInvitation[]>([]);
  const [inviteLink, setInviteLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);
  // The stable the "Leave or delete" dialog was opened for. Its result is kept apart from `notice`, which is cleared
  // when the active stable changes: here that change is the result.
  const [leaving, setLeaving] = useState<Stable | null>(null);
  const [leftNotice, setLeftNotice] = useState("");
  const canManage = stableRole === "owner" || stableRole === "manager";
  const invitesByEmail = useFeatures().invitesByEmail;
  useEffect(() => {
    if (location.hash.includes("invite="))
      history.replaceState(null, "", location.pathname + location.search);
  }, []);
  useEffect(() => {
    setInviteLink("");
    setRole("member");
    setError("");
    setNotice("");
  }, [active?.id]);
  useEffect(() => {
    setMembers([]);
    setInvites([]);
    if (!stableId) return;
    const controller = new AbortController();
    const headers = { "X-Stayblz-Stable": stableId };
    void Promise.all([
      api
        .get<{ members: Teammate[] }>("/api/workspaces/members", {
          signal: controller.signal,
          headers,
        })
        .then((d) => {
          if (!controller.signal.aborted) setMembers(Array.isArray(d.members) ? d.members : []);
        }),
      canManage
        ? api
            .get<{ invitations: typeof invites }>(
              "/api/workspaces/invitations",
              { signal: controller.signal, headers, cache: "reload" },
            )
            .then((d) => {
              if (!controller.signal.aborted) setInvites(Array.isArray(d.invitations) ? d.invitations : []);
            })
        : Promise.resolve(),
    ]).catch((reason) => {
      if (!controller.signal.aborted)
        setError(
          reason instanceof Error
            ? reason.message
            : "Team could not be loaded.",
        );
    });
    return () => controller.abort();
  }, [stableId, stableRole, version]);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setLeftNotice("");
    try {
      await action();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The change could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      const d = await api.post<{ stable: Stable }>("/api/workspaces", { name });
      const list = await reload();
      if (!list.some((s) => s.id === d.stable.id))
        throw Error("Stable created. Reload your stable list to continue.");
      setName("");
      setNotice("Stable created. Choose it from the stable selector.");
    });
  }
  async function accept(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      await api.post("/api/workspaces/accept-invitation", {
        token: token.trim(),
      });
      setToken("");
      await reload();
      setNotice("Invitation accepted. Choose your stable to continue.");
    });
  }
  async function invite(e: FormEvent) {
    e.preventDefault();
    const invitedStable = active?.id;
    await run(async () => {
      const d = await stableApi.post<{ token: string }>(
        "/api/workspaces/invitations",
        { email, role },
      );
      if (activeId.current !== invitedStable) return;
      setInviteLink(`${location.origin}/stables#invite=${d.token}`);
      setEmail("");
      setVersion((v) => v + 1);
      setNotice(
        "Invitation created. Share the link with that teammate; no email was sent.",
      );
    });
  }
  // Managers and members. The request names the stable they were asked about, whatever is selected by then.
  async function leave(stable: Stable) {
    const sure = await confirm({
      title: `Leave ${stable.name}?`,
      message: `You lose access to its horses, tracker, Virtual Stayblz list${stable.role === "manager" ? ", team chats and Barn office" : " and team chats"}. What you added stays with the stable. To come back, you need a new invitation.`,
      confirmLabel: "Leave stable",
      tone: "danger",
    });
    if (!sure) return;
    await run(async () => {
      await api.post("/api/workspaces/leave", {}, { headers: { "X-Stayblz-Stable": stable.id } });
      setLeftNotice(`You have left ${stable.name}.`);
      await reload();
    });
  }
  return (
    <div className="sg-page sg-team">
      <header className="page-head">
        <div className="eyebrow">Your workspace</div>
        <h1>My stables & team</h1>
        <p className="sub">
          Own a stable, join a team, and keep private work with the right
          people.
        </p>
      </header>
      <button
        className="ws-button inventory-add"
        disabled={busy || loading}
        onClick={() =>
          void run(async () => {
            await reload();
            setVersion((v) => v + 1);
          })
        }
      >
        Refresh stables & team
      </button>
      {loadError && (
        <p className="form-error" role="alert">
          {loadError}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {(notice || leftNotice) && (
        <p className="ws-notice" role="status">
          {notice || leftNotice}
        </p>
      )}
      <div className="team-grid">
        <section className="panel team-card">
          <h2>Your stables</h2>
          {loading ? (
            <p>Loading…</p>
          ) : stables.length ? (
            <label>
              Active stable
              <select
                aria-label="Active stable"
                value={active?.id ?? ""}
                onChange={(e) => {
                  setLeftNotice("");
                  select(e.target.value);
                }}
              >
                {stables.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.role}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>No stables yet. Create one or accept an invitation.</p>
          )}
          <form onSubmit={create}>
            <label>
              New stable name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
              />
            </label>
            <button className="ws-button" disabled={busy || !name.trim()}>
              Create stable
            </button>
          </form>
        </section>
        <section className="panel team-card">
          <h2>Join a stable</h2>
          <p>
            Sign in with the email addressed by the invitation. Invitations
            expire after seven days.
          </p>
          <form onSubmit={accept}>
            <label>
              Invitation code
              <input
                type="password"
                autoComplete="off"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
                maxLength={64}
              />
            </label>
            <button className="ws-button" disabled={busy || !token.trim()}>
              Accept invitation
            </button>
          </form>
        </section>
      </div>
      {active && (
        <section className="panel team-card">
          <h2>{active.name} · Team</h2>
          <p>
            Your stable role: {active.role}. Owners and managers maintain horse
            records. All members can post updates and message their conversation
            participants.
          </p>
          <ul className="team-list team-members">
            {members.map((m) => {
              const email = canManage ? memberEmail(m) : "";
              const you = m.id === user?.id;
              return (
              <li key={m.id} className="team-member">
                <span className="gx-avatar team-avatar" aria-hidden="true">
                  <AvatarFace id={m.id}>{initialsOf(m.displayName)}</AvatarFace>
                </span>
                <div className="team-member-main">
                  <div className="team-member-name">
                    <strong>{m.displayName}</strong>
                    {you && <span className="team-you">You</span>}
                  </div>
                  {email && <span className="team-member-email">{email}</span>}
                </div>
                <span className={`team-role is-${m.role}`}>{ROLE_LABEL[m.role] ?? m.role}</span>
                {active.role === "owner" && m.role !== "owner" && (
                  <select
                    aria-label={`Role for ${m.displayName}`}
                    value={m.role}
                    disabled={busy}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      void run(async () => {
                        await stableApi.patch(
                          `/api/workspaces/members/${m.id}`,
                          { role: nextRole },
                        );
                        await reload();
                        setVersion((v) => v + 1);
                      });
                    }}
                  >
                    <option value="member">Member</option>
                    <option value="manager">Manager</option>
                  </select>
                )}
                {canManage &&
                  m.role !== "owner" &&
                  (active.role === "owner" || m.role === "member") && (
                    <button
                      className="ws-button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await stableApi.post(
                            `/api/workspaces/members/${m.id}/remove`,
                          );
                          setVersion((v) => v + 1);
                          setNotice(
                            "Team member removed. Their stable access has ended.",
                          );
                        })
                      }
                    >
                      Remove {m.displayName}
                    </button>
                  )}
              </li>
              );
            })}
          </ul>
          {canManage && invitesByEmail && active && (
            <BarnEmailInvite
              stable={active}
              canInviteManager={active.role === "owner"}
              invites={invites}
              busy={busy}
              onChanged={() => setVersion((v) => v + 1)}
              onNotice={setNotice}
              onError={setError}
            />
          )}
          {canManage && !invitesByEmail && (
            <>
              <h3>Invite a teammate</h3>
              <form onSubmit={invite} className="team-invite">
                <label>
                  Teammate email
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={254}
                    required
                  />
                </label>
                <label>
                  Stable role
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="member">Member</option>
                    {active.role === "owner" && (
                      <option value="manager">Manager</option>
                    )}
                  </select>
                </label>
                <button className="ws-button" disabled={busy}>
                  Create invitation
                </button>
              </form>
              {inviteLink && (
                <label>
                  Invitation link · copy and share privately
                  <input
                    readOnly
                    value={inviteLink}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              )}
              <h3>Pending invitations</h3>
              {invites.length ? (
                <ul className="team-list team-invites">
                  {invites.map((i) => (
                    <li key={i.id} className="team-invite-row">
                      <div className="team-invite-main">
                        <strong>{i.email}</strong>
                        <span className="team-invite-meta">
                          <span className={`team-role is-${i.role}`}>{ROLE_LABEL[i.role as Stable["role"]] ?? i.role}</span>
                          <span className="team-invite-expires">Expires {fmtDate(i.expires_at)}</span>
                        </span>
                      </div>
                      {(active.role === "owner" || i.role === "member") && (
                        <button
                          className="ws-button"
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              await stableApi.post(
                                `/api/workspaces/invitations/${i.id}/revoke`,
                              );
                              setVersion((v) => v + 1);
                            })
                          }
                        >
                          Revoke
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No pending invitations.</p>
              )}
            </>
          )}
          <div className="sx-section">
            <div>
              <h3>{active.role === "owner" ? "Leave or delete this stable" : "Leave this stable"}</h3>
              <p>
                {active.role === "owner"
                  ? "Hand it over to a teammate, or delete it permanently."
                  : "Your access ends right away. The stable and its records stay."}
              </p>
            </div>
            <button
              type="button"
              className="ws-button sx-open"
              disabled={busy || loading}
              onClick={() => (active.role === "owner" ? setLeaving(active) : void leave(active))}
            >
              {active.role === "owner" ? "Leave or delete" : "Leave stable"}
            </button>
          </div>
        </section>
      )}
      {leaving && (
        <StableExitDialog
          stable={leaving}
          members={members}
          onClose={() => setLeaving(null)}
          onDone={(message) => {
            setLeaving(null);
            void run(async () => {
              setLeftNotice(message);
              await reload();
            });
          }}
        />
      )}
    </div>
  );
}
