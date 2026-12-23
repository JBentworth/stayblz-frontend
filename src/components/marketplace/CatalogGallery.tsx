import { useEffect, useState } from "react";
import { videoRoleLabel, type CatalogMedia } from "./catalogParse";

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
  const current = items[Math.min(index, Math.max(items.length - 1, 0))];

  useEffect(() => {
    setIndex(0);
    setBroken(false);
  }, [name, items.length]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(false);
      if (event.key === "ArrowRight") setIndex((value) => (items.length ? (value + 1) % items.length : 0));
      if (event.key === "ArrowLeft") setIndex((value) => (items.length ? (value - 1 + items.length) % items.length : 0));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [lightbox, items.length]);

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
      {current.label ? <span className="mc-stage-label">{current.label}</span> : null}
      {items.length > 1 ? (
        <span className="mc-stage-count" aria-live="polite">
          {index + 1} / {items.length}
        </span>
      ) : null}
    </div>
  );

  return (
    <div className="mc-gallery">
      {stage}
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
      {lightbox && current.kind !== "video" && picture && !broken ? (
        <div className="mc-lightbox" role="dialog" aria-modal="true" aria-label={`${name} photo`}>
          <button type="button" className="mc-lightbox-close" onClick={() => setLightbox(false)}>
            Close
          </button>
          <img src={picture} alt={`${name} ${current.label || `photo ${index + 1}`}`} />
        </div>
      ) : null}
    </div>
  );
}
