import { useState } from "react";
import Modal from "../../Modal";
import DialogHead from "../../ui/DialogHead";
import { useWorkspace } from "../../../workspace";
import { useStableBilling, type Client, type StayblzInvite } from "./stableBillingApi";
import {
  barnSignupLink,
  channelDelivered,
  inviteFailure,
  mailtoHref,
  readInviteStamp,
  readInviteUrl,
  smsHref,
} from "./clientStayblz";

/**
 * The owner chooses how an invite goes out. Opening this sheet sends nothing.
 * Copy, Send by Text, and Send by Email are the only triggers.
 */
export default function InviteClientModal({
  client,
  onClose,
  onInvited,
}: {
  client: Client;
  onClose: () => void;
  onInvited: (invite: StayblzInvite) => void;
}) {
  const billing = useStableBilling();
  const barn = useWorkspace().active?.name?.trim() || "Your barn";
  const [busy, setBusy] = useState<"link" | "sms" | "email" | null>(null);
  const [status, setStatus] = useState("");
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [handoff, setHandoff] = useState<{ href: string; label: string } | null>(null);

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = value;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.left = "-9999px";
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand("copy");
        area.remove();
        return ok;
      } catch {
        return false;
      }
    }
  }

  function openExternal(href: string) {
    const popup = window.open(href, "_blank", "noopener,noreferrer");
    return !!popup;
  }

  async function run(channel: "link" | "sms" | "email") {
    if (busy) return;
    if (channel === "sms" && !client.phone.trim()) return;
    if (channel === "email" && !client.email.trim()) return;
    setBusy(channel);
    setError("");
    setStatus("");
    setHint("");
    setHandoff(null);
    const origin = window.location.origin;
    let url = barnSignupLink(origin);
    let missing = false;
    let delivered = channel === "link";
    try {
      const result = await billing.inviteClient(client.id, channel);
      url = readInviteUrl(result, origin);
      delivered = channelDelivered(result, channel);
      onInvited({
        status: "pending",
        invitedAt: readInviteStamp(result) || new Date().toISOString(),
        url,
      });
    } catch (err) {
      const kind = inviteFailure(err);
      if (kind === "error") {
        setError(err instanceof Error ? err.message : "The invite couldn't be prepared.");
        setBusy(null);
        return;
      }
      missing = kind === "missing";
      delivered = false;
      url = barnSignupLink(origin);
    }

    if (channel === "link") {
      const copied = await copyText(url);
      setLink(url);
      setStatus(copied ? "Link copied" : "Select the link and copy it.");
      if (missing) setHint("The invite service isn't on yet. This is a Stayblz signup link.");
    } else if (!delivered) {
      const share =
        channel === "sms"
          ? smsHref(client.phone, `${barn} invited you to Stayblz. Join here: ${url}`)
          : mailtoHref(client.email, "You're invited to Stayblz", `${barn} invited you to Stayblz. Create your account: ${url}`);
      openExternal(share);
      setHandoff({ href: share, label: channel === "sms" ? "Open text" : "Open email" });
      setStatus(channel === "sms" ? "Texting isn't on yet. Nothing was sent." : "Email isn't on yet. Nothing was sent.");
      if (missing) setHint("The invite service isn't on yet. This opens a Stayblz signup link.");
    } else {
      setStatus(channel === "sms" ? "Text sent." : "Email sent.");
    }
    setBusy(null);
  }

  return (
    <Modal
      label={`Invite ${client.name} to Stayblz`}
      onClose={busy ? () => undefined : onClose}
      className="gx-layer bl-dialog bl-invite"
    >
      <DialogHead kicker="Stayblz" title={`Invite ${client.name}`} onClose={busy ? undefined : onClose} />
      <div className="dlg bl-invite-body">
        {client.company ? <p className="bl-invite-who">{client.company}</p> : null}
        <dl className="bl-invite-facts">
          <div>
            <dt>Email</dt>
            <dd>{client.email.trim() || "None on file"}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{client.phone.trim() || "None on file"}</dd>
          </div>
        </dl>
        <p className="bl-invite-note">Nothing is sent unless you click Send.</p>
        <div className="bl-invite-actions">
          <button type="button" className="bl-cta" data-autofocus disabled={!!busy} onClick={() => void run("link")}>
            {busy === "link" ? "Copying…" : "Copy invite link"}
          </button>
          <button type="button" className="bl-glass-btn" disabled={!!busy || !client.phone.trim()} onClick={() => void run("sms")}>
            {busy === "sms" ? "Sending…" : "Send by Text"}
          </button>
          <button type="button" className="bl-glass-btn" disabled={!!busy || !client.email.trim()} onClick={() => void run("email")}>
            {busy === "email" ? "Sending…" : "Send by Email"}
          </button>
        </div>
        {link ? (
          <label className="bl-invite-link">
            <span>Invite link</span>
            <input readOnly value={link} aria-label="Invite link" autoComplete="off" onFocus={(e) => e.currentTarget.select()} />
          </label>
        ) : null}
        {status ? (
          <p className="bl-invite-status" role="status">
            {status}
          </p>
        ) : null}
        {hint ? <p className="bl-invite-note">{hint}</p> : null}
        {handoff ? (
          <a className="bl-glass-btn bl-invite-open" href={handoff.href}>
            {handoff.label}
          </a>
        ) : null}
        {error ? (
          <p className="bl-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
