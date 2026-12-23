import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { videoRoleLabel, type CatalogMedia } from "./catalogParse";

function pageTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function PlayMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

function usable(item: CatalogMedia) {
  return !!(item.url || item.posterUrl || item.videoUrl);
}

function Thumb({
  item,
  active,
  index,
  onPick,
}: {
  item: CatalogMedia;
  active: boolean;
  index: number;
  onPick: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const picture = item.posterUrl || item.url;
  const showImage = !!picture && !broken;
  return (
    <button
      type="button"
      className={`mc-thumb${active ? " is-active" : ""}${item.kind === "video" ? " is-video" : ""}`}
      role="tab"
      aria-selected={active}
      aria-label={`${item.kind === "video" ? videoRoleLabel(item.role ?? "") : "Photo"} ${index + 1}`}
      onClick={onPick}
    >
      {showImage ? (
        <img src={picture} alt="" onError={() => setBroken(true)} />
      ) : (
        <span className="mc-thumb-fallback">{item.kind === "video" ? "Video" : "Photo"}</span>
      )}
      {item.kind === "video" ? (
        <span className="mc-thumb-play" aria-hidden="true">
          <PlayMark />
        </span>
      ) : null}
    </button>
  );
}

export default function CatalogGallery({
  name,
  media,
}: {
  name: string;
  media: CatalogMedia[];
}) {
  const items = media.filter(usable);
  const [index, setIndex] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [broken, setBroken] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const countRef = useRef(items.length);
  countRef.current = items.length;
  const current = items[Math.min(index, Math.max(items.length - 1, 0))];
  const go = (step: number) => {
    const count = countRef.current;
    if (!count) return;
    setIndex((value) => (value + step + count) % count);
    setBroken(false);
  };

  useEffect(() => {
    setIndex(0);
    setBroken(false);
    setLightbox(false);
  }, [name, items.length]);

  useEffect(() => {
    if (!lightbox) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(false);
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [lightbox]);

  if (!items.length) {
    return (
      <div className="mc-stage is-empty">
        <span>Photos and videos will appear here when the seller adds them.</span>
      </div>
    );
  }

  const picture = current.posterUrl || current.url;
  const stage = (
    <div className={`mc-stage${current.kind === "video" ? " is-video" : ""}`}>
      {current.kind === "video" && current.videoUrl ? (
        <video
          key={current.videoUrl}
          src={current.videoUrl}
          poster={picture || undefined}
          controls
          playsInline
          preload="metadata"
          aria-label={`${name}, ${current.label || videoRoleLabel(current.role ?? "")}`}
        />
      ) : picture && !broken ? (
        <button type="button" className="mc-stage-open" onClick={() => setLightbox(true)} aria-label={`Open ${name} gallery`}>
          <img src={picture} alt={`${name} ${current.label || `photo ${index + 1}`}`} onError={() => setBroken(true)} />
        </button>
      ) : (
        <span className="mc-stage-fallback">{current.kind === "video" ? "Video preview unavailable" : "Photo unavailable"}</span>
      )}
      {picture && !broken && current.kind !== "video" ? (
        <button type="button" className="mc-stage-expand" onClick={() => setLightbox(true)} aria-label={`Expand ${name} photo`}>
          Expand
        </button>
      ) : null}
      {current.label ? <span className="mc-stage-label">{current.label}</span> : null}
    </div>
  );

  return (
    <div className="mc-gallery">
      {stage}
      {items.length > 1 ? (
        <span className="mc-stage-count" aria-live="polite">
          {index + 1} / {items.length}
        </span>
      ) : null}
      {items.length > 1 ? (
        <div className="mc-thumbs" role="tablist" aria-label="Listing photos and videos">
          {items.map((item, itemIndex) => (
            <Thumb
              key={`${item.id ?? item.videoUrl ?? item.url}-${itemIndex}`}
              item={item}
              index={itemIndex}
              active={itemIndex === index}
              onPick={() => {
                setIndex(itemIndex);
                setBroken(false);
              }}
            />
          ))}
        </div>
      ) : null}
      {lightbox && picture && !broken
        ? createPortal(
            <div
              className="mc-lightbox gx-layer"
              data-theme={pageTheme()}
              role="dialog"
              aria-modal="true"
              aria-label={`${name} photo ${index + 1} of ${items.length}`}
              onClick={(event) => event.target === event.currentTarget && setLightbox(false)}
            >
              <button
                ref={closeRef}
                type="button"
                className="mc-lightbox-close"
                onClick={() => setLightbox(false)}
                aria-label="Close"
              >
                Close
              </button>
              {items.length > 1 ? (
                <>
                  <button type="button" className="mc-lightbox-nav is-prev" onClick={() => go(-1)} aria-label="Previous photo">
                    ‹
                  </button>
                  <button type="button" className="mc-lightbox-nav is-next" onClick={() => go(1)} aria-label="Next photo">
                    ›
                  </button>
                </>
              ) : null}
              <img src={picture} alt={`${name} ${current.label || `photo ${index + 1}`}`} />
              {items.length > 1 ? (
                <span className="mc-lightbox-count" aria-live="polite">
                  {index + 1} / {items.length}
                </span>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
