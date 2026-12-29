import { useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../components/Modal";
import { useAuth } from "../auth";
import { useWorkspace } from "../workspace";
import { copyText } from "../components/overview/onboarding";
import { inviteNativeShareData, inviteShareText, memberInviteUrl, trackInviteShared } from "./memberInvite";
import "./invite.css";

type Tab = "friend" | "barn";

/** Compact "Invite" sheet: personal link, copy, native share / text, and the barn-owner client invite path. */
export default function InviteSheet({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const { stables } = useWorkspace();
  const [tab, setTab] = useState<Tab>("friend");
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const url = memberInviteUrl(user?.id ?? "");
  const text = inviteShareText(url);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const barn = stables.find((stable) => stable.role === "owner" || stable.role === "manager") ?? null;

  async function copy() {
    const ok = await copyText(url);
    setCopied(ok);
    setNote(ok ? "Link copied." : "Couldn't copy. Select the link and copy it.");
    if (ok) trackInviteShared("copy");
  }

  async function share() {
    if (!canShare) return;
    try {
      await navigator.share(inviteNativeShareData(url));
      setNote("Shared.");
      trackInviteShared("native");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy();
    }
  }

  return (
    <Modal label="Invite to Stayblz" className="gx-layer modal-sm mi-modal" onClose={onClose}>
      <div className="mi-sheet" data-testid="invite-sheet">
        <header className="mi-head">
          <div>
            <p className="mi-kicker">Stayblz</p>
            <h2>Invite</h2>
          </div>
          <button type="button" className="mi-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="mi-tabs" role="tablist" aria-label="Who are you inviting?">
          <button type="button" role="tab" id="mi-tab-friend" aria-selected={tab === "friend"} aria-controls="mi-panel-friend" onClick={() => setTab("friend")}>
            Invite a racing friend
          </button>
          <button type="button" role="tab" id="mi-tab-barn" aria-selected={tab === "barn"} aria-controls="mi-panel-barn" onClick={() => setTab("barn")}>
            Invite an owner to my barn
          </button>
        </div>

        {tab === "friend" ? (
          <div role="tabpanel" id="mi-panel-friend" aria-labelledby="mi-tab-friend" className="mi-panel">
            <p className="mi-lede">Send your personal link. They land on a welcome page with your name and can join in under a minute.</p>
            <label className="mi-label" htmlFor="mi-link">Your invite link</label>
            <input id="mi-link" className="mi-link" readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
            <div className="mi-actions">
              <button type="button" className="mi-primary" onClick={() => void copy()}>
                {copied ? "Copied" : "Copy link"}
              </button>
              {canShare ? (
                <button type="button" className="mi-glass" onClick={() => void share()}>
                  Share via Text
                </button>
              ) : (
                <a className="mi-glass" href={`sms:?&body=${encodeURIComponent(text)}`} onClick={() => trackInviteShared("sms")}>
                  Share via Text
                </a>
              )}
            </div>
            <p className="mi-note" role="status">{note}</p>
          </div>
        ) : (
          <div role="tabpanel" id="mi-panel-barn" aria-labelledby="mi-tab-barn" className="mi-panel">
            {barn ? (
              <>
                <p className="mi-lede">
                  Invite an owner from <strong>{barn.name}</strong>'s client list in Barn Office. Each client gets their own link that connects them to their horses and invoices.
                </p>
                <Link className="mi-primary mi-block" to="/workspace/billing/clients" onClick={onClose}>
                  Open Barn Office clients
                </Link>
              </>
            ) : (
              <>
                <p className="mi-lede">
                  Barn Office client invites are for barn owners and managers. Set up your barn to invite owners and share horses, care updates, and invoices.
                </p>
                <Link className="mi-primary mi-block" to="/workspace/billing" onClick={onClose}>
                  Go to Barn Office
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
