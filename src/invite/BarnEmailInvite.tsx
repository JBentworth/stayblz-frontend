import { useEffect, useState, type FormEvent } from "react";
import { fmtDate } from "../appTime";
import { useStableApi, type Stable } from "../workspace";
import {
  barnInviteJoinUrl,
  deliveryNotice,
  inviteErrorText,
  normalizeInviteEmail,
  normalizeInvitePhone,
  readBarnInviteTokens,
  rememberBarnInviteToken,
  type BarnInvitation,
  type InviteDelivery,
} from "./emailInvites";
import "./email-invites.css";

type InviteAnswer = { invitation: BarnInvitation; token: string; delivery?: InviteDelivery };

export default function BarnEmailInvite({
  stable,
  canInviteManager,
  invites,
  busy,
  onChanged,
  onNotice,
  onError,
}: {
  stable: Stable;
  canInviteManager: boolean;
  invites: BarnInvitation[];
  busy: boolean;
  onChanged: () => void;
  onNotice: (message: string) => void;
  onError: (message: string) => void;
}) {
  const stableApi = useStableApi();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("member");
  const [sending, setSending] = useState(false);
  const [tokens, setTokens] = useState<Record<string, string>>(() => readBarnInviteTokens());
  const locked = busy || sending;

  useEffect(() => {
    setName("");
    setEmail("");
    setPhone("");
    setRole("member");
  }, [stable.id]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const cleanEmail = normalizeInviteEmail(email);
    const cleanPhone = normalizeInvitePhone(phone);
    if (!name.trim()) return onError("Enter their name.");
    if (!cleanEmail) return onError("Enter a valid email address.");
    if (!cleanPhone.ok) return onError("Enter a valid US phone number, or leave phone blank.");
    setSending(true);
    onError("");
    onNotice("");
    try {
      const answer = await stableApi.post<InviteAnswer>("/api/workspaces/invitations", {
        email: cleanEmail,
        role,
        ...(cleanPhone.phone ? { phone: cleanPhone.phone } : {}),
      });
      rememberBarnInviteToken(answer.invitation.id, answer.token);
      setTokens((current) => ({ ...current, [answer.invitation.id]: answer.token }));
      onNotice(`${name.trim()} was invited. ${deliveryNotice(answer.delivery, true)}`);
      setName("");
      setEmail("");
      setPhone("");
      onChanged();
    } catch (error) {
      onError(inviteErrorText(error, "The invitation couldn't be sent."));
    } finally {
      setSending(false);
    }
  }

  async function copyLink(invite: BarnInvitation) {
    onError("");
    try {
      let token = tokens[invite.id];
      if (!token) {
        const answer = await stableApi.post<InviteAnswer>(`/api/workspaces/invitations/${invite.id}/resend`, {});
        token = answer.token;
        rememberBarnInviteToken(invite.id, token);
        setTokens((current) => ({ ...current, [invite.id]: token }));
        onChanged();
      }
      await navigator.clipboard.writeText(barnInviteJoinUrl(token));
      onNotice("Invite link copied.");
    } catch (error) {
      onError(inviteErrorText(error, "The invite link couldn't be copied."));
    }
  }

  async function resend(invite: BarnInvitation) {
    onError("");
    try {
      const answer = await stableApi.post<InviteAnswer>(`/api/workspaces/invitations/${invite.id}/resend`, {});
      rememberBarnInviteToken(invite.id, answer.token);
      setTokens((current) => ({ ...current, [invite.id]: answer.token }));
      onNotice(`Invite resent to ${invite.email}. ${deliveryNotice(answer.delivery, true)}`);
      onChanged();
    } catch (error) {
      onError(inviteErrorText(error, "The invitation couldn't be resent."));
    }
  }

  async function cancel(invite: BarnInvitation) {
    onError("");
    try {
      await stableApi.post(`/api/workspaces/invitations/${invite.id}/revoke`, {});
      onNotice(`Invite to ${invite.email} cancelled.`);
      onChanged();
    } catch (error) {
      onError(inviteErrorText(error, "The invitation couldn't be cancelled."));
    }
  }

  return (
    <div className="ei-pending">
      <h3>Invite</h3>
      <form className="ei-form" onSubmit={(event) => void send(event)}>
        <div className="ei-grid">
          <label className="ei-field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required />
          </label>
          <label className="ei-field">
            <span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" required />
          </label>
          <label className="ei-field">
            <span>Phone (optional)</span>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} autoComplete="tel" />
            <small>Text invites coming soon</small>
          </label>
          <label className="ei-field">
            <span>Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="member">Member</option>
              {canInviteManager && <option value="manager">Manager</option>}
            </select>
          </label>
        </div>
        <div className="ei-actions">
          <button type="submit" className="ei-btn" disabled={locked}>
            {sending ? "Sending…" : "Send invite"}
          </button>
        </div>
      </form>

      <h3>Pending invites</h3>
      {invites.length ? (
        <ul className="ei-pending-list">
          {invites.map((invite) => (
            <li key={invite.id}>
              <div className="ei-pending-who">
                <strong>{invite.email}</strong>
                <small>
                  {invite.role} · expires {fmtDate(invite.expires_at)}
                  {invite.phone ? " · phone saved" : ""}
                </small>
                <span className="ei-status">Pending</span>
              </div>
              {(stable.role === "owner" || invite.role === "member") && (
                <div className="ei-row-actions">
                  <button type="button" className="ei-btn-quiet" disabled={locked} onClick={() => void resend(invite)}>
                    Resend
                  </button>
                  <button type="button" className="ei-btn-quiet" disabled={locked} onClick={() => void copyLink(invite)}>
                    Copy link
                  </button>
                  <button type="button" className="ei-btn-danger" disabled={locked} onClick={() => void cancel(invite)}>
                    Cancel
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ei-muted">No pending invites.</p>
      )}
    </div>
  );
}
