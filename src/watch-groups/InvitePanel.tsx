import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../api";
import { peopleApi } from "../components/messenger/chatApi";
import type { Person } from "../components/messenger/types";
import { useConfirm } from "../components/ui/Confirm";
import { watchGroupsApi, type WatchGroup, type WatchInvite } from "./api";

export default function InvitePanel({
  group,
  onChanged,
}: {
  group: WatchGroup;
  onChanged: () => void;
}) {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [picked, setPicked] = useState<Person | null>(null);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [createdUrl, setCreatedUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const pending = group.pendingInvites ?? [];

  useEffect(() => {
    const text = query.trim();
    if (!open || text.length < 2) {
      setPeople([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void peopleApi.search(text, controller.signal).then((answer) => {
        if (!controller.signal.aborted) setPeople((answer.people ?? []).filter((person) => !group.members.some((member) => member.userId === person.id)));
      }).catch(() => {
        if (!controller.signal.aborted) setPeople([]);
      });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, group.members]);

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!picked && !email.trim() && !phone.trim()) {
      setError("Choose a Stayblz member, or enter an email or phone.");
      return;
    }
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const answer = await watchGroupsApi.invite(group.id, picked
        ? { userId: picked.id }
        : { email: email.trim() || undefined, phone: phone.trim() || undefined });
      setCreatedUrl(answer.invite.inviteUrl);
      setPicked(null);
      setQuery("");
      setEmail("");
      setPhone("");
      onChanged();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The invite could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (invite: WatchInvite) => {
    const ok = await confirm({
      title: "Revoke this invite?",
      message: `${invite.name || invite.email || invite.phone || "This person"} will no longer be able to use this link.`,
      confirmLabel: "Revoke invite",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await watchGroupsApi.revokeInvite(group.id, invite.id);
      onChanged();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The invite could not be revoked.");
    }
  };

  return (
    <div className="wg-form">
      {group.role === "owner" ? (
        <button type="button" className="btn-primary" onClick={() => setOpen((value) => !value)}>
          {open ? "Close invite" : "Invite"}
        </button>
      ) : null}

      {open && group.role === "owner" ? (
        <form className="wg-form" onSubmit={(event) => void send(event)}>
          <p className="wg-note">Search Stayblz members, or invite someone by email or phone. Nothing is sent until you tap Send invite.</p>
          <label>
            Search Stayblz members
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPicked(null); }} placeholder="Name" autoComplete="off" />
          </label>
          {people.length ? (
            <ul className="wg-suggest" aria-label="Member matches">
              {people.map((person) => (
                <li key={person.id}>
                  <button type="button" onClick={() => { setPicked(person); setQuery(person.name); setPeople([]); }}>
                    {person.name}
                    <small>Stayblz member</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {picked ? <p className="wg-note">Selected: {picked.name}</p> : null}
          <label>
            Email
            <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" />
          </label>
          <label>
            Phone
            <input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" autoComplete="tel" />
          </label>
          <button className="btn-primary" type="submit" disabled={busy}>
            {busy ? "Sending…" : "Send invite"}
          </button>
        </form>
      ) : null}

      {group.inviteUrl ? (
        <div className="wg-linkbox">
          <label className="wg-field">
            Group invite link
            <input readOnly value={group.inviteUrl} />
          </label>
          <button type="button" className="btn-quiet" onClick={() => void copy(group.inviteUrl!)}>
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      ) : null}

      {createdUrl ? (
        <div className="wg-linkbox" role="status">
          <p className="wg-note">Invite ready. Copy the link if email or text is not set up.</p>
          <label className="wg-field">
            Invite link
            <input readOnly value={createdUrl} />
          </label>
          <button type="button" className="btn-quiet" onClick={() => void copy(createdUrl)}>
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      ) : null}

      {group.role === "owner" ? (
        <>
          <h3>Pending invites</h3>
          {pending.length === 0 ? <p className="wg-note">No pending invites.</p> : null}
          <ul className="wg-list">
            {pending.map((invite) => (
              <li key={invite.id} className="wg-row">
                <span>
                  <strong>{invite.name || invite.email || invite.phone || "Invite"}</strong>
                  <span className="wg-meta">{[invite.email, invite.phone].filter(Boolean).join(" · ") || "Waiting to join"}</span>
                </span>
                <div className="wg-actions">
                  {invite.inviteUrl ? (
                    <button type="button" className="btn-quiet" onClick={() => void copy(invite.inviteUrl!)}>Copy link</button>
                  ) : null}
                  <button type="button" className="btn-quiet" onClick={() => void revoke(invite)}>Revoke</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {error ? <p className="wg-error" role="alert">{error}</p> : null}
    </div>
  );
}
