import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { isVideoId, watchUrl } from "./youtube";

type AirPlayVideo = HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void };

const CastIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 16.1A5 5 0 0 1 5.9 20" />
    <path d="M2 12.05A9 9 0 0 1 9.95 20" />
    <path d="M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6" />
    <circle cx="2" cy="20" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const CloseIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

function visibleVideo(screen: HTMLElement | null) {
  return screen?.querySelector<HTMLVideoElement>("video:not([hidden])") ?? null;
}

function youtubeHrefFromScreen(screen: HTMLElement | null, fallback: string) {
  const frame = screen?.querySelector<HTMLIFrameElement>("iframe.tv-embed, iframe.tvg-preview, iframe");
  if (frame?.src) {
    try {
      const path = new URL(frame.src).pathname;
      const id = path.match(/\/embed\/([A-Za-z0-9_-]{11})/)?.[1] ?? "";
      if (isVideoId(id)) return watchUrl(id);
    } catch {
      // Keep the page's own YouTube address.
    }
  }
  return fallback;
}

function canAirPlay(video: AirPlayVideo) {
  return typeof video.webkitShowPlaybackTargetPicker === "function";
}

function canRemotePrompt(video: HTMLVideoElement) {
  return !!video.remote && typeof video.remote.prompt === "function";
}

/**
 * Cast to TV, in the strip above the player. A direct HLS <video> uses AirPlay or Remote Playback
 * when the browser offers them. A YouTube embed cannot be cast from this page, so the popover
 * opens YouTube, where the native Cast button works.
 */
export default function CastControl({
  screen,
  youtubeHref = "",
}: {
  screen: RefObject<HTMLElement>;
  youtubeHref?: string;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [href, setHref] = useState(youtubeHref);
  const [box, setBox] = useState<{ top: number; right: number } | null>(null);

  const place = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(320, window.innerWidth - 24);
    let right = Math.max(12, window.innerWidth - rect.right);
    if (window.innerWidth - right - width < 12) right = Math.max(12, window.innerWidth - width - 12);
    setBox({ top: rect.bottom + 8, right });
  };

  const theme = typeof document === "undefined" ? "" : document.querySelector(".gx-shell")?.getAttribute("data-theme") ?? "";

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const showPopover = (nextHref: string) => {
    setHref(nextHref);
    place();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onMove = () => place();
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  const onCast = async () => {
    if (open) {
      close();
      return;
    }
    const root = screen.current;
    const video = visibleVideo(root) as AirPlayVideo | null;
    if (video) {
      if (canAirPlay(video)) {
        video.webkitShowPlaybackTargetPicker?.();
        return;
      }
      if (canRemotePrompt(video)) {
        try {
          await video.remote.prompt();
          return;
        } catch (error) {
          const name = error instanceof DOMException ? error.name : "";
          if (name === "NotAllowedError" || name === "AbortError") return;
        }
      }
      showPopover("");
      return;
    }
    showPopover(youtubeHrefFromScreen(root, youtubeHref));
  };

  return (
    <div className="tvg-cast">
      <button
        ref={buttonRef}
        type="button"
        className="tvg-cast-btn"
        aria-label="Cast to TV"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => void onCast()}
      >
        <CastIcon />
        <span>Cast to TV</span>
      </button>
      {open && box && createPortal(
        <div
          ref={popoverRef}
          className="gx-layer tvg-cast-pop gx-glass"
          data-theme={theme || undefined}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          style={{ top: box.top, right: box.right }}
        >
          <header className="tvg-cast-pop-head">
            <h2 id={titleId}>Cast to TV</h2>
            <button ref={closeRef} type="button" className="tvg-cast-close" aria-label="Close cast options" onClick={close}>
              <CloseIcon />
            </button>
          </header>
          {href ? (
            <a className="tvg-btn tvg-btn-primary tvg-cast-yt" href={href} target="_blank" rel="noopener noreferrer">
              Open in YouTube to Cast
            </a>
          ) : null}
          <p className="tvg-cast-tip">
            On Chrome or Edge, open the browser menu and choose Cast to send this Stayblz tab to your TV.
            On iPhone, iPad, or Mac, use AirPlay or Screen Mirroring.
          </p>
        </div>,
        document.body,
      )}
    </div>
  );
}
