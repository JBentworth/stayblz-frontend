import { useEffect, useRef, useState, type ReactNode } from "react";
import { clipPosterSources, youtubeIdFrom } from "../../tv/workoutShare";

type Still = {
  posterUrl?: string;
  posterPath?: string;
  youtubeId?: string;
  embedUrl?: string;
  url?: string;
  mediaPath?: string;
};

type Props = Still & {
  title: string;
  kicker?: string;
  detail?: string;
  duration?: string;
  label: string;
  onPlay: () => void;
  top?: ReactNode;
};

type Watcher = { ratio: number; top: number; play: () => void; stop: () => void };
const watchers = new Map<HTMLElement, Watcher>();
let current: HTMLElement | null = null;
let phoneTimer = 0;

function phoneLayout() {
  return window.matchMedia("(max-width: 800px)").matches;
}

function previewsBlocked() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true;
}

function chooseVisible() {
  window.clearTimeout(phoneTimer);
  if (!phoneLayout() || previewsBlocked()) {
    if (current) watchers.get(current)?.stop();
    current = null;
    return;
  }
  let best: HTMLElement | null = null;
  let bestRatio = 0.6;
  let bestTop = Infinity;
  for (const [el, watcher] of watchers) {
    if (watcher.ratio < 0.6) continue;
    const box = el.getBoundingClientRect();
    if (watcher.ratio > bestRatio || (watcher.ratio === bestRatio && box.top < bestTop)) {
      best = el;
      bestRatio = watcher.ratio;
      bestTop = box.top;
    }
  }
  if (best === current) return;
  if (current) watchers.get(current)?.stop();
  current = best;
  if (!best) return;
  const play = watchers.get(best)!.play;
  phoneTimer = window.setTimeout(() => {
    if (current === best) play();
  }, 450);
}

function stillList(input: Still) {
  const id = youtubeIdFrom({
    youtubeId: input.youtubeId,
    embedUrl: input.embedUrl,
    url: input.url,
    posterUrl: input.posterUrl,
  });
  return {
    id,
    sources: clipPosterSources({ ...input, posterUrl: input.posterUrl, posterPath: input.posterPath, youtubeId: input.youtubeId, embedUrl: input.embedUrl, url: input.url }),
  };
}

/** Thumbnail, then a real frame, then a muted preview. The hit target always opens the full player. */
export function TilePreview({ title, kicker = "STAYBLZ.", detail, duration, label, onPlay, top, ...still }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef(0);
  const { id, sources } = stillList(still);
  const media = still.mediaPath || "";
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState(false);
  const image = !failed && index < sources.length ? sources[index] : "";
  const fileStill = !image && !!media;
  const brand = !image && !fileStill && !preview;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const watcher: Watcher = {
      ratio: 0,
      top: 0,
      play: () => setPreview(true),
      stop: () => setPreview(false),
    };
    watchers.set(el, watcher);
    const observer = new IntersectionObserver((entries) => {
      watcher.ratio = entries[0]?.intersectionRatio ?? 0;
      el.dataset.ratio = String(Math.round(watcher.ratio * 100));
      chooseVisible();
    }, { threshold: [0, 0.25, 0.6, 0.75, 1] });
    window.addEventListener("scroll", chooseVisible, true);
    observer.observe(el);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => chooseVisible();
    motion.addEventListener("change", onMotion);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", chooseVisible, true);
      watchers.delete(el);
      if (current === el) current = null;
      motion.removeEventListener("change", onMotion);
      window.clearTimeout(hoverTimer.current);
      chooseVisible();
    };
  }, []);

  function enter() {
    if (phoneLayout() || previewsBlocked()) return;
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setPreview(true), 300);
  }
  function leave() {
    window.clearTimeout(hoverTimer.current);
    if (!phoneLayout()) setPreview(false);
  }

  const showYoutube = preview && !!id && !previewsBlocked();
  const showFile = (preview || fileStill) && !!media && !showYoutube;
  const previewSrc = id
    ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&controls=0&playsinline=1&start=3&end=8&loop=1&playlist=${id}&rel=0&modestbranding=1`
    : "";

  return (
    <div
      ref={root}
      className={`tile-still${brand ? " is-brand" : ""}`}
      data-preview={preview ? "on" : "off"}
      data-title={title}
      data-poster={sources[0] ?? ""}
      onMouseEnter={enter}
      onMouseLeave={leave}
    >
      <button type="button" className="tile-hit" aria-label={label} onClick={onPlay} onFocus={enter} onBlur={leave} />
      {showYoutube ? (
        <iframe className="tile-media" src={previewSrc} title="" tabIndex={-1} allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" />
      ) : showFile ? (
        <video
          className="tile-media"
          src={preview ? media : `${media}#t=1`}
          muted
          playsInline
          autoPlay={preview}
          preload={preview ? "auto" : "metadata"}
          disablePictureInPicture
          onLoadedData={(event) => {
            const node = event.currentTarget;
            if (node.currentTime < 1) node.currentTime = 1;
            if (preview) void node.play().catch(() => undefined);
          }}
          onTimeUpdate={(event) => {
            const node = event.currentTarget;
            if (preview && node.currentTime > 6) node.currentTime = 1;
          }}
        />
      ) : image ? (
        <img
          className="tile-media"
          src={image}
          alt=""
          onError={() => {
            if (index + 1 < sources.length) setIndex(index + 1);
            else setFailed(true);
          }}
        />
      ) : null}
      <span className="tile-shade" aria-hidden="true" />
      {top && <span className="tile-top tvg-thumb-top">{top}</span>}
      <span className="tile-play" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5z" /></svg>
      </span>
      {duration && <span className="tile-duration tvg-duration">{duration}</span>}
      {(kicker || detail) && (
        <span className="tile-copy">
          {kicker ? <b>{kicker}</b> : null}
          {detail && <small>{detail}</small>}
        </span>
      )}
    </div>
  );
}
