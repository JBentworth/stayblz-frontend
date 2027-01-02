import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../api";
import { useConfirm } from "../components/ui/Confirm";
import { createWatchInvite, getWatchOnCall, listWatchInvites, revokeWatchInvite, saveWatchOnCall } from "./api";
import FindSomeone from "./FindSomeone";
import { inviteContactLabel, messagingConfigured, moveId } from "./parse";
import type { WatchInvite, WatchInviteCreated, WatchViewer } from "./types";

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
  const [viewers, setViewers] = useState<WatchViewer[]>([]);
  const [invites, setInvites] = useState<WatchInvite[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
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
        setViewers(list.viewers);
        setInvites(list.invites.filter((row) => row.status === "pending" || !row.status));
        const known = new Set(list.viewers.map((row) => row.id));
        const next = order.userIds.filter((id) => known.has(id));
        for (const viewer of list.viewers) {
          if (!next.includes(viewer.id)) next.push(viewer.id);
        }
        setOnCall(next);
        setError("");
      })
      .catch((caught) => {
        if (signal?.aborted) return;
        if (caught instanceof ApiError && caught.status === 403 && !owner) {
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

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const nextEmail = email.trim();
    const nextPhone = phone.trim();
    if (!nextEmail && !nextPhone) {
      setError("Enter an email or a phone number.");
      return;
    }
    setSending(true);
    setError("");
    setCopied(false);
    try {
      const result = await createWatchInvite(barnId, {
        ...(nextEmail ? { email: nextEmail } : {}),
        ...(nextPhone ? { phone: nextPhone } : {}),
        ...(name.trim() ? { name: name.trim() } : {}),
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

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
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
      title: "Revoke this invite?",
      message: `${inviteContactLabel(invite)} will no longer be able to use this link.`,
      confirmLabel: "Revoke invite",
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

  return (
    <section className="gx-glass bw-panel" aria-labelledby="bw-who-title">
      <h2 id="bw-who-title">Who can watch</h2>
      <p className="bw-muted">Invite people to watch this barn live. Invites go out only when you press Send.</p>
      <FindSomeone barnId={barnId} barnName={barnName} onInvited={() => load()} />
      {loading ? <p className="bw-muted" role="status">Loading viewers…</p> : null}
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}

      <h3>On-call order</h3>
      <p className="bw-muted">Foaling alarms call this list from top to bottom until someone answers.</p>
      {onCall.length === 0 && !loading ? <p className="bw-muted">Add viewers to set an on-call order.</p> : null}
      <ol className="bw-oncall">
        {onCall.map((id, index) => {
          const viewer = viewers.find((row) => row.id === id);
          return (
            <li key={id}>
              <span className="bw-oncall-rank">{index + 1}</span>
              <strong>{viewer ? inviteContactLabel(viewer) : id}</strong>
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

      <h3>Viewers</h3>
      {viewers.length === 0 && !loading ? <p className="bw-muted">No extra viewers yet.</p> : null}
      <ul className="bw-people">
        {viewers.map((row) => (
          <li key={row.id}>
            <strong>{inviteContactLabel(row)}</strong>
            <span>{[row.email, row.phone].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>

      <h3>Pending invites</h3>
      {invites.length === 0 && !loading ? <p className="bw-muted">No pending invites.</p> : null}
      <ul className="bw-people">
        {invites.map((row) => (
          <li key={row.id}>
            <div>
              <strong>{inviteContactLabel(row)}</strong>
              <span>{[row.email, row.phone].filter(Boolean).join(" · ") || (row.invitedUserId ? "In-app invite" : "Link invite")}</span>
            </div>
            <div className="bw-actions">
              {row.link ? (
                <button type="button" className="bw-btn-quiet" onClick={() => void copy(row.link)}>
                  Copy link
                </button>
              ) : null}
              {owner ? (
                <button type="button" className="bw-btn-quiet" onClick={() => void revoke(row)}>
                  Revoke
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      {owner ? (
        <form className="bw-invite-form" onSubmit={(event) => void send(event)}>
          <h3>Not on Stayblz? Invite by email or phone</h3>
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
            <p>Text and email aren't set up for this barn. Copy the link and send it yourself.</p>
          )}
          <label>
            Invite link
            <input readOnly value={created.link} />
          </label>
          <button type="button" className="bw-btn-quiet" onClick={() => void copy(created.link)}>
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
