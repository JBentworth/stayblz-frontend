import { useEffect, useMemo, useState } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import {
  containsCommerceWords,
  groupSafeMarketplacePost,
  marketplaceFacebookHref,
  marketplaceShareUrl,
  type MarketplaceShareListing,
} from "../../share/marketplaceShare";
import { downloadPhotoCard, renderMarketplacePhotoCard } from "../../share/marketplacePhotoCard";
import "../layout-glass.css";
import "./facebook-share-pack.css";

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const input = document.createElement("textarea");
      input.value = value;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.left = "-9999px";
      document.body.appendChild(input);
      input.select();
      const ok = document.execCommand("copy");
      input.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export default function FacebookSharePack({
  listing,
  justPublished = false,
  onClose,
}: {
  listing: MarketplaceShareListing;
  justPublished?: boolean;
  onClose: () => void;
}) {
  const generated = useMemo(() => groupSafeMarketplacePost(listing), [listing]);
  const [post, setPost] = useState(generated);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [preview, setPreview] = useState("");
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [cardNote, setCardNote] = useState("Drawing the Stayblz photo card…");
  const [downloadError, setDownloadError] = useState("");
  const shareUrl = marketplaceShareUrl(listing.id);
  const facebookHref = marketplaceFacebookHref(listing.id);

  useEffect(() => {
    setPost(generated);
  }, [generated]);

  useEffect(() => {
    let cancelled = false;
    setCardNote("Drawing the Stayblz photo card…");
    setPreview("");
    setCardBlob(null);
    renderMarketplacePhotoCard(listing)
      .then((card) => {
        if (cancelled) return;
        setPreview(card.dataUrl);
        setCardBlob(card.blob);
        setCardNote(card.usedPhoto ? "" : "No listing photo could be drawn, so this card uses the Stayblz fallback.");
      })
      .catch(() => {
        if (!cancelled) setCardNote("The photo card couldn't be drawn. You can still copy the post and share the link.");
      });
    return () => {
      cancelled = true;
    };
  }, [listing]);

  async function copyPost() {
    setCopyError("");
    const ok = await copyText(post);
    if (!ok) {
      setCopied(false);
      setCopyError("The post couldn't be copied. Select the text and copy it yourself.");
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  }

  function download() {
    setDownloadError("");
    if (!cardBlob) {
      setDownloadError("The photo card isn't ready yet.");
      return;
    }
    downloadPhotoCard(cardBlob, listing.name);
  }

  return (
    <Modal label="Share to Facebook" className="gx-layer modal-wide fsp-modal" onClose={onClose}>
      <DialogHead
        kicker="Facebook Share Pack"
        title={justPublished ? "Your listing is live — share it to Facebook Groups" : "Share to Facebook"}
        onClose={onClose}
      />
      <div className="fsp">
        <section className="fsp-card gx-glass" aria-labelledby="fsp-copy-title">
          <p className="fsp-kicker">Group-safe post</p>
          <h3 id="fsp-copy-title">Copy a Facebook Groups post</h3>
          <p className="fsp-help">
            This copy leaves out live-animal commerce phrases so it can go in Groups. Edit it if you like, then copy the post and link.
          </p>
          <label className="fsp-label" htmlFor="fsp-post">
            Post text
          </label>
          <textarea
            id="fsp-post"
            className="fsp-post"
            value={post}
            rows={8}
            onChange={(event) => {
              setPost(event.target.value);
              setCopied(false);
            }}
          />
          {containsCommerceWords(post) && (
            <p className="fsp-warn" role="status">
              Facebook Groups often hide posts with sale language. The generated copy stays group-safe.
            </p>
          )}
          <p className="fsp-link">
            <span>Share link</span>
            <a href={shareUrl}>{shareUrl}</a>
          </p>
          <button type="button" className="fsp-btn fsp-btn-primary" onClick={() => void copyPost()}>
            {copied ? "Copied" : "Copy post & link"}
          </button>
          {copied && (
            <p className="fsp-ok" role="status">
              Copied
            </p>
          )}
          {copyError && (
            <p className="fsp-error" role="alert">
              {copyError}
            </p>
          )}
        </section>

        <section className="fsp-card gx-glass" aria-labelledby="fsp-card-title">
          <p className="fsp-kicker">Photo card</p>
          <h3 id="fsp-card-title">Branded Stayblz graphic</h3>
          <p className="fsp-help">A 1200 × 1200 PNG you can drop straight into a Facebook Group.</p>
          <div className="fsp-preview" aria-live="polite">
            {preview ? (
              <img src={preview} alt={`${listing.name} Stayblz photo card preview`} width={1200} height={1200} />
            ) : (
              <p className="fsp-muted">{cardNote || "Drawing the Stayblz photo card…"}</p>
            )}
          </div>
          {preview && cardNote && <p className="fsp-muted">{cardNote}</p>}
          <button type="button" className="fsp-btn" onClick={download} disabled={!cardBlob}>
            Download graphic (PNG)
          </button>
          {downloadError && (
            <p className="fsp-error" role="alert">
              {downloadError}
            </p>
          )}
        </section>

        <section className="fsp-card gx-glass" aria-labelledby="fsp-share-title">
          <p className="fsp-kicker">Facebook</p>
          <h3 id="fsp-share-title">Share the listing link</h3>
          <p className="fsp-help">Opens Facebook's share dialog with the Stayblz Open Graph link.</p>
          <a className="fsp-btn fsp-btn-primary" href={facebookHref} target="_blank" rel="noopener noreferrer">
            Share to Facebook
          </a>
        </section>
      </div>
    </Modal>
  );
}
