import { useState } from "react";
import { useAuth } from "../auth";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { TopLayer } from "../components/community/HorseShare";
import { prefersNativeShare, type ShareNetwork } from "./links";
import { horseShareLine, horseShareUrl, type HorseSharePreview } from "./horseLinks";
import { recordHorseShare } from "./recordHorseShare";
import { ShareMark } from "./shareMarks";
import "./horse-share.css";

const SOCIAL: { id: ShareNetwork; label: string }[] = [
  { id: "x", label: "X" },
  { id: "facebook", label: "Facebook" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "whatsapp", label: "WhatsApp" },
];

/**
 * Share Horse: preview, text, copy, and social. One gradient action (Copy link).
 * Every link is /h/:id with ref and utm. The share counter is best-effort.
 */
export default function HorseShareSheet({
  horse,
  onClose,
  onFeed,
  campaign = "horse_share",
}: {
  horse: HorseSharePreview;
  onClose: () => void;
  /** My horses can still post the horse to the Feed. */
  onFeed?: () => void;
  campaign?: string;
}) {
  const { user } = useAuth();
  const sharerId = user?.id ?? "";
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const nativeOk = prefersNativeShare();
  const urlFor = (source: string) => horseShareUrl(horse.id, sharerId, source, campaign);

  function counted(source: ShareNetwork | string) {
    recordHorseShare(horse.id, source);
  }

  async function copy() {
    const url = urlFor("copy");
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      try {
        const input = document.createElement("textarea");
        input.value = url;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.left = "-9999px";
        document.body.appendChild(input);
        input.select();
        ok = document.execCommand("copy");
        input.remove();
      } catch {
        ok = false;
      }
    }
    setCopied(ok);
    setNote(ok ? "Link copied" : "Couldn't copy the link. Select it from the address after it opens.");
    if (ok) counted("copy");
  }

  async function native() {
    const url = urlFor("native");
    if (!navigator.share) {
      await copy();
      return;
    }
    try {
      await navigator.share({ title: horse.name, text: `${horse.name} on Stayblz`, url });
      counted("native");
      setNote("Shared");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy();
    }
  }

  const sms = `sms:?&body=${encodeURIComponent(horseShareLine(horse, "sms", sharerId, campaign))}`;
  const facts = [horse.breed, horse.sex, horse.age, horse.color].filter(Boolean).join(" · ");
  const parents = [horse.sire && `Sire ${horse.sire}`, horse.dam && `Dam ${horse.dam}`].filter(Boolean).join(" · ");
  const stat = (value: number | null) => (value == null ? "—" : value.toLocaleString("en-US"));

  return (
    <TopLayer>
      <Modal label={`Share ${horse.name}`} className="gx-layer" onClose={onClose}>
        <div className="hs-sheet">
          <DialogHead kicker="Share horse" title={horse.name} onClose={onClose} />
          <div className="hs-preview">
            <span className="hs-photo" aria-hidden="true">
              {horse.photoUrl ? <img src={horse.photoUrl} alt="" /> : horse.initials}
            </span>
            <div className="hs-preview-copy">
              {horse.raceData && <span className="hs-kicker is-race">Race data</span>}
              <strong>{horse.name}</strong>
              {facts && <small>{facts}</small>}
              {parents && <small>{parents}</small>}
              {horse.trainer && <small>Trainer {horse.trainer}</small>}
            </div>
          </div>
          <dl className="hs-stats">
            <div><dt>Starts</dt><dd>{stat(horse.starts)}</dd></div>
            <div><dt>Wins</dt><dd>{stat(horse.wins)}</dd></div>
            <div><dt>Earnings</dt><dd>{horse.earnings || "—"}</dd></div>
          </dl>
          {horse.logCount != null && horse.logCount > 0 && (
            <p className="hs-line">{horse.logCount} {horse.logCount === 1 ? "race" : "races"} in the log</p>
          )}
          <div className="hs-actions">
            <div className="hs-row">
              <a className="hs-btn is-wide" href={sms} onClick={() => counted("sms")}>Text</a>
              <button type="button" className="hs-btn is-primary" onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</button>
            </div>
            <div className="hs-social" aria-label="Share to social media">
              {SOCIAL.map((item) => (
                <a
                  key={item.id}
                  className="hs-btn"
                  href={socialHref(item.id, horse, sharerId, campaign)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => counted(item.id)}
                >
                  <span aria-hidden="true"><ShareMark id={item.id} /></span>
                  {item.label}
                </a>
              ))}
            </div>
            {nativeOk && (
              <button type="button" className="hs-btn is-wide" onClick={() => void native()}>
                More
                <small style={{ fontWeight: 600, color: "var(--gx-muted)" }}>Instagram, iMessage…</small>
              </button>
            )}
            <p className="hs-note" role="status">{note}</p>
            {onFeed && (
              <button type="button" className="hs-feed" onClick={onFeed}>Post to the Feed</button>
            )}
          </div>
        </div>
      </Modal>
    </TopLayer>
  );
}

function socialHref(network: ShareNetwork, horse: HorseSharePreview, sharerId: string, campaign: string): string {
  const page = encodeURIComponent(horseShareUrl(horse.id, sharerId, network, campaign));
  const line = encodeURIComponent(horseShareLine(horse, network, sharerId, campaign));
  if (network === "facebook") return `https://www.facebook.com/sharer/sharer.php?u=${page}`;
  if (network === "x") return `https://twitter.com/intent/tweet?url=${page}&text=${encodeURIComponent(horse.name)}`;
  if (network === "linkedin") return `https://www.linkedin.com/sharing/share-offsite/?url=${page}`;
  return `https://wa.me/?text=${line}`;
}
