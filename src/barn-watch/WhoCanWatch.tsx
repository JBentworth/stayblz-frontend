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
  searchWatchPeople,
} from "./api";
import { inviteContactLabel, moveId } from "./parse";
import type { WatchAccessPerson, WatchInvite, WatchInviteCreated, WatchMemberHit, WatchViewer } from "./types";

function chipClass(status: string) {
  if (status === "accepted") return "bw-chip is-accepted";
  if (status === "expired") return "bw-chip is-expired";
  if (status === "declined" || status === "revoked") return "bw-chip is-expired";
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

export default function WhoCanWatch({ barnId }: { barnId: string }) {
  const confirm = useConfirm();
  const [owner, setOwner] = useState<WatchAccessPerson | null>(null);
  const [managers, setManagers] = useState<WatchAccessPerson[]>([]);
  const [viewers, setViewers] = useState<WatchViewer[]>([]);
  const [invites, setInvites] = useState<WatchInvite[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [inviteMode, setInviteMode] = useState<"member" | "guest">("member");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<WatchMemberHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [created, setCreated] = useState<WatchInviteCreated | null>(null);
  const [copied, setCopied] = useState(false);
  const [onCall, setOnCall] = useState<string[]>([]);
  const [savingOrder, setSavingOrder] = useState(false);

  const load = (signal?: AbortSignal) => {
    setLoading(true);
    return Promise.all([listWatchInvites(barnId, signal), getWatchOnCall(barnId, signal).catch(() => ({ userIds: [] as string[] }))])
      .then(([list, order]) => {
        setOwner(list.owner);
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
  }, [barnId]);

  useEffect(() => {
    if (inviteMode !== "member") return;
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      void searchWatchPeople(barnId, q, controller.signal)
        .then((people) => {
          if (!controller.signal.aborted) setHits(people);
        })
        .catch(() => {
          if (!controller.signal.aborted) setHits([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 200);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [barnId, inviteMode, query]);

  const sendGuest = async (event: FormEvent) => {
    event.preventDefault();
    const nextName = name.trim();
    const nextEmail = email.trim();
    const nextPhone = phone.trim();
    if (!nextName && !nextEmail && !nextPhone) {
      setError("Enter a name, or an email or phone number.");
      return;
    }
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
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The invite could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const inviteMember = async (person: WatchMemberHit) => {
    setSending(true);
    setError("");
    try {
      await createWatchInvite(barnId, { invitedUserId: person.id, name: person.displayName });
      setQuery("");
      setHits([]);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The invite could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const share = async (link: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Barn Watch invite", text: "Watch the barn cameras on Stayblz", url: link });
        return;
      } catch {
        /* Fall through to copy when the share sheet is cancelled or unavailable. */
      }
    }
    await copy(link);
  };

  const sharePending = async (invite: WatchInvite) => {
    try {
      const refreshed = invite.link ? { link: invite.link } : await refreshWatchInviteLink(barnId, invite.id);
      setCreated({ id: invite.id, link: refreshed.link, sent: { email: false, sms: false } });
      await share(refreshed.link);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The invite link could not be made.");
    }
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

  const revoke = async (invite: WatchInvite) => {
    const ok = await confirm({
      title: invite.status === "accepted" ? "Remove this viewer?" : "Revoke this invite?",
      message: `${inviteContactLabel(invite)} will no longer be able to watch this barn.`,
      confirmLabel: invite.status === "accepted" ? "Remove" : "Revoke invite",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await revokeWatchInvite(barnId, invite.id);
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
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}

      <ul className="bw-people">
        {owner ? (
          <li>
            <div>
              <strong>{owner.name || "Barn owner"}</strong>
              <span>Owner</span>
            </div>
            <span className={chipClass("accepted")}>Accepted</span>
          </li>
        ) : null}
        {managers.map((row) => (
          <li key={row.id}>
            <div>
              <strong>{row.name || "Manager"}</strong>
              <span>Manager</span>
            </div>
            <span className={chipClass("accepted")}>Accepted</span>
          </li>
        ))}
        {viewers.map((row) => {
          const invite = acceptedInvites.find((item) => item.acceptedUserId === row.id);
          return (
            <li key={row.id}>
              <div>
                <strong>{inviteContactLabel(row)}</strong>
                <span>{when(row.acceptedAt || invite?.acceptedAt || "") || "Viewer"}</span>
              </div>
              <div className="bw-actions">
                <span className={chipClass("accepted")}>Accepted</span>
                {invite ? (
                  <button type="button" className="bw-btn-quiet" onClick={() => void revoke(invite)}>
                    Remove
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
              <span>
                {[row.email, row.phone, row.invitedUserId ? "Stayblz member" : "Invite link"].filter(Boolean).join(" · ")}
                {row.createdAt ? ` · ${when(row.createdAt)}` : ""}
              </span>
            </div>
            <div className="bw-actions">
              <span className={chipClass("pending")}>Pending</span>
              <button type="button" className="bw-btn-quiet" onClick={() => void sharePending(row)}>
                Share
              </button>
              <button type="button" className="bw-btn-quiet" onClick={() => void revoke(row)}>
                Revoke
              </button>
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
      {!loading && !owner && viewers.length === 0 && pending.length === 0 ? <p className="bw-muted">No extra viewers yet.</p> : null}

      <h3>Invite someone</h3>
      <div className="bw-invite-modes" role="tablist" aria-label="Invite options">
        <button type="button" className={`bw-tab${inviteMode === "member" ? " is-on" : ""}`} onClick={() => setInviteMode("member")}>
          Stayblz member
        </button>
        <button type="button" className={`bw-tab${inviteMode === "guest" ? " is-on" : ""}`} onClick={() => setInviteMode("guest")}>
          Someone not on Stayblz
        </button>
      </div>

      {inviteMode === "member" ? (
        <div className="bw-invite-form">
          <p className="bw-muted">Search by name. They get an in-app notification to accept or decline.</p>
          <label>
            Name
            <input value={query} onChange={(event) => setQuery(event.target.value)} autoComplete="off" placeholder="Search Stayblz members" />
          </label>
          {searching ? <p className="bw-muted" role="status">Searching…</p> : null}
          <ul className="bw-people">
            {hits.map((person) => (
              <li key={person.id}>
                <div className="bw-member-hit">
                  {person.avatar ? <img src={person.avatar} alt="" width={36} height={36} /> : <span className="bw-avatar-fallback" aria-hidden="true" />}
                  <div>
                    <strong>{person.displayName}</strong>
                    <span>{person.stableName || "Stayblz member"}</span>
                  </div>
                </div>
                <button type="button" className="bw-btn" disabled={sending} onClick={() => void inviteMember(person)}>
                  Invite
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <form className="bw-invite-form" onSubmit={(event) => void sendGuest(event)}>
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
          <button type="submit" className="bw-btn" disabled={sending}>
            {sending ? "Sending…" : "Send"}
          </button>
        </form>
      )}

      {created ? (
        <div className="bw-created" role="status">
          {created.sent.email || created.sent.sms ? (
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
          const label = viewer ? inviteContactLabel(viewer) : manager?.name || (owner?.id === id ? owner.name : id);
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
