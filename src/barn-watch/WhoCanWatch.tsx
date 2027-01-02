import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../api";
import { useConfirm } from "../components/ui/Confirm";
import {
  createWatchInvite,
  getWatchOnCall,
  listWatchInvites,
  refreshWatchInviteLink,
  revokeWatchInvite,
  saveWatchOnCall,
} from "./api";
import FindSomeone from "./FindSomeone";
import { guestInviteReady, inviteContactLabel, messagingConfigured, moveId } from "./parse";
import type { WatchAccessPerson, WatchInvite, WatchInviteCreated, WatchViewer } from "./types";

function chipClass(status: string) {
  if (status === "accepted") return "bw-chip is-accepted";
  if (status === "expired" || status === "declined" || status === "revoked") return "bw-chip is-expired";
  return "bw-chip is-pending";
}

function chipLabel(status: string) {
  if (status === "accepted") return "Accepted";
  if (status === "expired") return "Expired";
  if (status === "declined") return "Declined";
  if (status === "revoked") return "Revoked";
  return "Pending";
}

function when(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

export default function WhoCanWatch({
  barnId,
  barnName,
  owner,
}: {
  barnId: string;
  barnName: string;
  owner: boolean;
}) {
  const confirm = useConfirm();
  const [accessOwner, setAccessOwner] = useState<WatchAccessPerson | null>(null);
  const [managers, setManagers] = useState<WatchAccessPerson[]>([]);
  const [viewers, setViewers] = useState<WatchViewer[]>([]);
  const [invites, setInvites] = useState<WatchInvite[]>([]);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [created, setCreated] = useState<WatchInviteCreated | null>(null);
  const [copied, setCopied] = useState(false);
  const [onCall, setOnCall] = useState<string[]>([]);
  const [savingOrder, setSavingOrder] = useState(false);
  const guestReady = guestInviteReady({ name, email, phone });
  const guestDirty = !!(name.trim() || email.trim() || phone.trim() || created);

  const note = (message: string) => {
    setToast(message);
    setError("");
  };

  const load = (signal?: AbortSignal) => {
    setLoading(true);
    return Promise.all([listWatchInvites(barnId, signal), getWatchOnCall(barnId, signal).catch(() => ({ userIds: [] as string[] }))])
      .then(([list, order]) => {
        setAccessOwner(list.owner);
        setManagers(list.managers);
        setViewers(list.viewers);
        setInvites(list.invites);
        const known = new Set([
          ...(list.owner ? [list.owner.id] : []),
          ...list.managers.map((row) => row.id),
          ...list.viewers.map((row) => row.id),
        ]);
        const next = order.userIds.filter((id) => known.has(id));
        for (const id of known) {
          if (!next.includes(id)) next.push(id);
        }
        setOnCall(next);
        setError("");
      })
      .catch((caught) => {
        if (signal?.aborted) return;
        if (caught instanceof ApiError && caught.status === 403 && !owner) {
          setAccessOwner(null);
          setManagers([]);
          setViewers([]);
          setInvites([]);
          setError("");
          return;
        }
        setError(caught instanceof ApiError ? caught.message : "The watch list could not be loaded.");
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  };

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [barnId, owner]);

  const resetGuest = () => {
    setName("");
    setEmail("");
    setPhone("");
    setCreated(null);
    setCopied(false);
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!guestReady || sending) return;
    const nextName = name.trim();
    const nextEmail = email.trim();
    const nextPhone = phone.trim();
    setSending(true);
    setError("");
    setCopied(false);
    try {
      const result = await createWatchInvite(barnId, {
        ...(nextName ? { name: nextName } : {}),
        ...(nextEmail ? { email: nextEmail } : {}),
        ...(nextPhone ? { phone: nextPhone } : {}),
        ...(!nextEmail && !nextPhone ? { channel: "link" } : {}),
      });
      setCreated(result);
      setName("");
      setEmail("");
      setPhone("");
      note(nextEmail || nextPhone ? "Invite sent." : "Share link created.");
      await load();
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : "The invite could not be sent.";
      setError(message);
      setToast("");
    } finally {
      setSending(false);
    }
  };

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      note("Link copied.");
    } catch {
      setCopied(false);
      setError("The link could not be copied.");
    }
  };

  const share = async (link: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Barn Watch invite", text: "Watch the barn cameras on Stayblz", url: link });
        note("Invite shared.");
        return;
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
      }
    }
    await copy(link);
  };

  const linkFor = async (invite: WatchInvite) => {
    if (invite.link) return invite.link;
    const refreshed = await refreshWatchInviteLink(barnId, invite.id);
    return refreshed.link;
  };

  const moveOnCall = async (id: string, direction: -1 | 1) => {
    const next = moveId(onCall, id, direction);
    if (next === onCall) return;
    setOnCall(next);
    setSavingOrder(true);
    try {
      const saved = await saveWatchOnCall(barnId, next);
      if (saved.userIds.length) setOnCall(saved.userIds);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The on-call order could not be saved.");
      await load();
    } finally {
      setSavingOrder(false);
    }
  };

  const revoke = async (invite: WatchInvite, accepted: boolean) => {
    const ok = await confirm({
      title: accepted ? "Remove this viewer?" : "Cancel this invite?",
      message: `${inviteContactLabel(invite)} will no longer be able to watch this barn.`,
      confirmLabel: accepted ? "Remove" : "Cancel invite",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await revokeWatchInvite(barnId, invite.id);
      note(accepted ? "Viewer removed." : "Invite cancelled.");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The invite could not be revoked.");
    }
  };

  const pending = invites.filter((row) => row.status === "pending" || !row.status);
  const closed = invites.filter((row) => row.status === "expired" || row.status === "declined" || row.status === "revoked");
  const acceptedInvites = invites.filter((row) => row.status === "accepted");

  return (
    <section className="gx-glass bw-panel" aria-labelledby="bw-who-title">
      <h2 id="bw-who-title">Who has access</h2>
      <p className="bw-muted">See who can watch this barn, then invite someone. Invites go out only when you press Send.</p>
      {loading ? <p className="bw-muted" role="status">Loading people…</p> : null}
      {toast ? (
        <p className="bw-toast" role="status">
          {toast}
        </p>
      ) : null}
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}

      <ul className="bw-people">
        {accessOwner ? (
          <li>
            <div>
              <strong>{accessOwner.name || "Barn owner"}</strong>
              <span>Owner</span>
            </div>
            <span className={chipClass("accepted")}>Owner</span>
          </li>
        ) : null}
        {managers.map((row) => (
          <li key={row.id}>
            <div>
              <strong>{row.name || "Manager"}</strong>
              <span>Manager</span>
            </div>
            <span className={chipClass("accepted")}>Manager</span>
          </li>
        ))}
        {viewers.map((row) => {
          const invite = acceptedInvites.find((item) => item.acceptedUserId === row.id || item.id === row.sourceInviteId);
          return (
            <li key={row.id}>
              <div>
                <strong>{inviteContactLabel(row)}</strong>
                <span>{when(row.acceptedAt || invite?.acceptedAt || "") || "Viewer"}</span>
              </div>
              <div className="bw-actions">
                <span className={chipClass("accepted")}>Viewer</span>
                {owner && invite ? (
                  <button type="button" className="bw-btn-quiet" onClick={() => void revoke(invite, true)}>
                    Revoke
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
        {pending.map((row) => (
          <li key={row.id}>
            <div>
              <strong>{inviteContactLabel(row)}</strong>
              <span>{[row.email, row.phone, row.invitedUserId ? "Stayblz member" : ""].filter(Boolean).join(" · ") || "Share link"}</span>
            </div>
            <div className="bw-actions">
              <span className={chipClass(row.status || "pending")}>{chipLabel(row.status || "pending")}</span>
              {owner && !row.invitedUserId ? (
                <>
                  <button
                    type="button"
                    className="bw-btn-quiet"
                    onClick={() =>
                      void linkFor(row)
                        .then((link) => copy(link))
                        .catch((caught) => setError(caught instanceof ApiError ? caught.message : "The invite link could not be made."))
                    }
                  >
                    Copy link
                  </button>
                  <button
                    type="button"
                    className="bw-btn-quiet"
                    onClick={() =>
                      void linkFor(row)
                        .then((link) => share(link))
                        .catch((caught) => setError(caught instanceof ApiError ? caught.message : "The invite link could not be made."))
                    }
                  >
                    Share
                  </button>
                </>
              ) : null}
              {owner ? (
                <button type="button" className="bw-btn-quiet" onClick={() => void revoke(row, false)}>
                  Cancel
                </button>
              ) : null}
            </div>
          </li>
        ))}
        {closed.map((row) => (
          <li key={row.id}>
            <div>
              <strong>{inviteContactLabel(row)}</strong>
              <span>{when(row.createdAt)}</span>
            </div>
            <span className={chipClass(row.status)}>{chipLabel(row.status)}</span>
          </li>
        ))}
      </ul>
      {!loading && !accessOwner && viewers.length === 0 && pending.length === 0 ? (
        <p className="bw-muted">No extra viewers yet.</p>
      ) : null}

      {owner ? (
        <>
          <h3>Invite someone</h3>
          <FindSomeone
            barnId={barnId}
            barnName={barnName}
            onInvited={async () => {
              note("Invite sent.");
              await load();
            }}
            onError={(message) => {
              setToast("");
              setError(message);
            }}
          />

          <form className="bw-invite-form" onSubmit={(event) => void send(event)}>
            <h3>Someone not on Stayblz</h3>
            <p className="bw-muted">Add a name, plus email or phone if you have it. Name alone makes a link you can share.</p>
            <label>
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
            </label>
            <label>
              Email
              <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" />
            </label>
            <label>
              Phone
              <input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" autoComplete="tel" />
            </label>
            <div className="bw-actions">
              <button type="submit" className="bw-btn" disabled={!guestReady || sending}>
                {sending ? "Sending…" : "Send"}
              </button>
              <button type="button" className="bw-btn-quiet" disabled={!guestDirty || sending} onClick={resetGuest}>
                Cancel
              </button>
            </div>
          </form>
        </>
      ) : null}

      {created ? (
        <div className="bw-created" role="status">
          {messagingConfigured(created.sent) ? (
            <p>
              Invite sent
              {created.sent.email ? " by email" : ""}
              {created.sent.email && created.sent.sms ? " and" : ""}
              {created.sent.sms ? " by text" : ""}.
            </p>
          ) : (
            <p>Share this link in Messenger, Messages, or anywhere else.</p>
          )}
          <label>
            Invite link
            <input readOnly value={created.link} />
          </label>
          <div className="bw-actions">
            <button type="button" className="bw-btn" onClick={() => void share(created.link)}>
              Share
            </button>
            <button type="button" className="bw-btn-quiet" onClick={() => void copy(created.link)}>
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </div>
      ) : null}

      <h3>On-call order</h3>
      <p className="bw-muted">Foaling alarms call this list from top to bottom until someone answers.</p>
      {onCall.length === 0 && !loading ? <p className="bw-muted">Add viewers to set an on-call order.</p> : null}
      <ol className="bw-oncall">
        {onCall.map((id, index) => {
          const viewer = viewers.find((row) => row.id === id);
          const manager = managers.find((row) => row.id === id);
          const label = viewer ? inviteContactLabel(viewer) : manager?.name || (accessOwner?.id === id ? accessOwner.name : id);
          return (
            <li key={id}>
              <span className="bw-oncall-rank">{index + 1}</span>
              <strong>{label}</strong>
              <div className="bw-actions">
                <button type="button" className="bw-btn-quiet" disabled={savingOrder || index === 0} onClick={() => void moveOnCall(id, -1)}>
                  Up
                </button>
                <button
                  type="button"
                  className="bw-btn-quiet"
                  disabled={savingOrder || index === onCall.length - 1}
                  onClick={() => void moveOnCall(id, 1)}
                >
                  Down
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
