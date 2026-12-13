import { useEffect, useState } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import Brand from "../Brand";

const DEFAULT_TITLE = "Stayblz: horse racing, horses and stables in one place";
const DEFAULT_DESCRIPTION =
  "Race entries and results, horse profiles you can follow, stallions, a horse marketplace, and tools for owners, trainers and stables.";

function setMeta(selector: string, value: string): () => void {
  const el = document.head.querySelector(selector);
  if (!el) return () => undefined;
  const previous = el.getAttribute("content") ?? "";
  el.setAttribute("content", value);
  return () => el.setAttribute("content", previous);
}

/** Stayblz link preview for a sale or hip. The crest stays the Stayblz mark. */
export function usePagePreview(title: string, description: string) {
  useEffect(() => {
    if (!title) return;
    const previousTitle = document.title;
    document.title = title;
    const restore = [
      setMeta('meta[property="og:title"]', title),
      setMeta('meta[property="og:description"]', description),
      setMeta('meta[name="description"]', description),
      setMeta('meta[property="og:url"]', window.location.href),
      setMeta('meta[property="og:site_name"]', "Stayblz"),
      setMeta('meta[property="og:image:alt"]', "The Stayblz horse crest"),
    ];
    return () => {
      document.title = previousTitle;
      restore.forEach((fn) => fn());
    };
  }, [title, description]);
}

export function stayblzPreviewTitle(name: string): string {
  return name ? `${name} | Stayblz` : DEFAULT_TITLE;
}

export { DEFAULT_DESCRIPTION, DEFAULT_TITLE };

/**
 * Share sheet with a Stayblz preview card. One tap opens it. Copy or the system share is the next tap.
 */
export default function ShareSheet({
  title,
  description,
  path,
  onClose,
}: {
  title: string;
  description: string;
  path: string;
  onClose: () => void;
}) {
  const [notice, setNotice] = useState("");
  const url = `${window.location.origin}${path}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch {
      setNotice("Copy the link from the address bar.");
    }
  }

  async function systemShare() {
    try {
      if (navigator.share) await navigator.share({ title, text: description, url });
      else await copy();
    } catch {
      /* The share sheet was closed. */
    }
  }

  return (
    <Modal onClose={onClose} label="Share on Stayblz" className="hub-share-modal">
      <DialogHead kicker="Stayblz" title="Share" onClose={onClose} titleId="hub-share-title" />
      <article className="hub-og" aria-label="Link preview">
        <div className="hub-og-mark">
          <Brand />
          <strong>Stayblz</strong>
        </div>
        <h3>{title.replace(/ \| Stayblz$/, "")}</h3>
        <p>{description}</p>
        <small>stayblz-app.com</small>
      </article>
      {notice && <p role="status">{notice}</p>}
      <div className="hub-share-actions">
        <button type="button" className="btn btn-primary" onClick={() => void copy()}>
          Copy link
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => void systemShare()}>
          Share
        </button>
      </div>
    </Modal>
  );
}
