import { useState } from "react";
import { useAuth } from "../auth";
import Modal from "../components/Modal";
import { TopLayer } from "../components/community/HorseShare";
import { prefersNativeShare, type ShareNetwork } from "./links";
import { horseShareLine, horseShareUrl, type HorseSharePreview } from "./horseLinks";
import { recordHorseShare } from "./recordHorseShare";
import { ShareMark } from "./shareMarks";
import AiLaunch from "../ai/AiLaunch";
import "./horse-share.css";

const CHANNELS: { id: ShareNetwork; label: string }[] = [
  { id: "sms", label: "Text" },
  { id: "x", label: "X" },
  { id: "facebook", label: "Facebook" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "whatsapp", label: "WhatsApp" },
];

/**
 * Share Horse: one full-width glass sheet. Copy link is the only gradient action.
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
  const copyUrl = urlFor("copy");

  function counted(source: ShareNetwork | string) {
    recordHorseShare(horse.id, source);
  }

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(copyUrl);
      ok = true;
    } catch {
      try {
        const input = document.createElement("textarea");
        input.value = copyUrl;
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
    setNote(ok ? "" : "Couldn't copy the link.");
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
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy();
    }
  }

  const facts = [horse.breed, horse.sex, horse.age, horse.color].filter(Boolean).join(" · ");
  const parents = [horse.sire && `Sire ${horse.sire}`, horse.dam && `Dam ${horse.dam}`].filter(Boolean).join(" · ");
  const stat = (value: number | null) => (value == null ? "—" : value.toLocaleString("en-US"));

  return (
    <TopLayer>
      <Modal label={`Share ${horse.name}`} className="gx-layer hs-modal" onClose={onClose}>
        <div className="hs-sheet">
          <header className="hs-head">
            <div>
              <p className="hs-kicker">Share horse</p>
              <p className="hs-sub">Share a preview link — new visitors can sign up to view the full profile</p>
            </div>
            <button type="button" className="hs-close" onClick={onClose} aria-label="Close">
              ×
            </button>
          </header>

          <article className="hs-card">
            <div className="hs-identity">
              <span className="hs-photo" aria-hidden="true">
                {horse.photoUrl ? <img src={horse.photoUrl} alt="" /> : horse.initials}
              </span>
              <div className="hs-id">
                {horse.raceData && <span className="hs-race">Race data</span>}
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
          </article>

          <div className="hs-linkbar">
            <span className="hs-url" title={copyUrl}>{shortUrl(copyUrl)}</span>
            <button type="button" className="hs-copy" onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</button>
          </div>

          <div className="hs-via">
            <p className="hs-kicker">Share via</p>
            <div className="hs-grid" role="group" aria-label="Share to social media">
              {CHANNELS.map((item) =>
                item.id === "sms" ? (
                  <a key={item.id} className="hs-chan" href={`sms:?&body=${encodeURIComponent(horseShareLine(horse, "sms", sharerId, campaign))}`} onClick={() => counted("sms")}>
                    <ShareMark id="sms" /> Text
                  </a>
                ) : (
                  <a
                    key={item.id}
                    className="hs-chan"
                    href={socialHref(item.id, horse, sharerId, campaign)}
                    target="_blank" rel="noopener noreferrer"
                    onClick={() => counted(item.id)}
                  >
                    <ShareMark id={item.id} /> {item.label}
                  </a>
                ),
              )}
              {nativeOk && (
                <button type="button" className="hs-chan" onClick={() => void native()}>
                  <ShareMark id="native" /> More
                </button>
              )}
            </div>
          </div>

          {note && <p className="hs-note" role="status">{note}</p>}
          <AiLaunch
            tool="listing"
            label="AI Listing & Update"
            prefill={{ horse: horse.name, horseId: horse.id, sire: horse.sire, dam: horse.dam, kind: "listing", source: "horse-share" }}
          />
          {onFeed && (
            <button type="button" className="hs-feed" onClick={onFeed}>Post to the Feed</button>
          )}
        </div>
      </Modal>
    </TopLayer>
  );
}

function shortUrl(full: string): string {
  try {
    const url = new URL(full);
    const path = url.pathname.length > 22 ? `${url.pathname.slice(0, 18)}…` : url.pathname;
    return `${url.host}${path}`;
  } catch {
    return full;
  }
}

function socialHref(network: ShareNetwork, horse: HorseSharePreview, sharerId: string, campaign: string): string {
  const page = encodeURIComponent(horseShareUrl(horse.id, sharerId, network, campaign));
  const line = encodeURIComponent(horseShareLine(horse, network, sharerId, campaign));
  if (network === "facebook") return `https://www.facebook.com/sharer/sharer.php?u=${page}`;
  if (network === "x") return `https://twitter.com/intent/tweet?url=${page}&text=${encodeURIComponent(horse.name)}`;
  if (network === "linkedin") return `https://www.linkedin.com/sharing/share-offsite/?url=${page}`;
  return `https://wa.me/?text=${line}`;
}
