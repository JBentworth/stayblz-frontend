import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { hostName, mediaLinkText } from "./format";
import { canPlaySaleVideo, isSaleVideo, mergeSaleMedia, youtubeId } from "./saleMedia";
import type { HipMedia } from "./types";

function shellTheme(): "dark" | "light" {
  return document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function photoLabel(item: HipMedia, index: number): string {
  if (isSaleVideo(item)) return `Walking video ${index + 1}`;
  return `Sale photo ${index + 1}`;
}

function SalePhotoLightbox({
  items,
  index,
  onClose,
  onIndex,
}: {
  items: HipMedia[];
  index: number;
  onClose: () => void;
  onIndex: (next: number) => void;
}) {
  const item = items[index];
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") onIndex((index + 1) % items.length);
      if (event.key === "ArrowLeft") onIndex((index - 1 + items.length) % items.length);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [index, items.length, onClose, onIndex]);

  if (!item) return null;
  const video = isSaleVideo(item);
  const yt = youtubeId(item.url);
  return createPortal(
    <div
      className="lc-photo-full gx-layer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lc-photo-full-title"
      data-theme={shellTheme()}
    >
      <header className="lc-pdf-full-head">
        <h2 id="lc-photo-full-title">{photoLabel(item, index)}</h2>
        <button type="button" className="sl-close lc-pdf-full-close" onClick={onClose}>
          Close
        </button>
      </header>
      <div className="lc-photo-full-body">
        {video && yt ? (
          <iframe
            className="lc-photo-frame"
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}`}
            title={photoLabel(item, index)}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : video && canPlaySaleVideo(item.url) ? (
          <video className="lc-photo-video" src={item.url} controls playsInline />
        ) : video ? (
          <p className="lc-photo-fallback">
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {mediaLinkText(item)}
            </a>
          </p>
        ) : (
          <img src={item.url} alt={photoLabel(item, index)} />
        )}
        {item.credit ? <p className="lc-photo-credit">Credit: {item.credit}</p> : null}
        {items.length > 1 ? (
          <div className="lc-photo-nav">
            <button type="button" className="lc-pdf-tool" onClick={() => onIndex((index - 1 + items.length) % items.length)}>
              Previous
            </button>
            <span>
              {index + 1} / {items.length}
            </span>
            <button type="button" className="lc-pdf-tool" onClick={() => onIndex((index + 1) % items.length)}>
              Next
            </button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/** Sale conformation photos and walking videos. Hidden when the hip has none. */
export function SalePhotos({ media }: { media: HipMedia[] }) {
  const items = useMemo(() => mergeSaleMedia(media), [media]);
  const [failed, setFailed] = useState<string[]>([]);
  const [openAt, setOpenAt] = useState<number | null>(null);
  const shown = items.filter((item) => !failed.includes(item.url));
  if (!shown.length) return null;

  return (
    <section className="lc-photos gx-glass" aria-label="Sale Photos">
      <p className="sl-kicker">Sale Photos</p>
      <div className="lc-photos-strip">
        {shown.map((item, index) => {
          const video = isSaleVideo(item);
          const yt = youtubeId(item.url);
          const thumb = yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : item.url;
          return (
            <button
              key={item.url}
              type="button"
              className="lc-photo-tile"
              onClick={() => setOpenAt(index)}
              aria-label={`Enlarge ${photoLabel(item, index)}`}
            >
              {video && !yt ? (
                <span className="lc-photo-play">Walk video · {hostName(item.url, item.host)}</span>
              ) : (
                <img
                  src={thumb}
                  alt=""
                  onError={() => setFailed((current) => (current.includes(item.url) ? current : [...current, item.url]))}
                />
              )}
              {video ? <span className="lc-photo-badge">Video</span> : null}
            </button>
          );
        })}
      </div>
      {openAt != null && shown[openAt] ? (
        <SalePhotoLightbox items={shown} index={openAt} onClose={() => setOpenAt(null)} onIndex={setOpenAt} />
      ) : null}
    </section>
  );
}
