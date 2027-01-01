import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
// The glass tokens (--gx-*) for `.gx-layer`, also on public pages that don't load the app shell.
import "../layout-glass.css";
import "./brief-notice.css";

const readAt = (key: string) => {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
};
const markShown = (key: string) => {
  try {
    localStorage.setItem(key, String(Date.now()));
  } catch {
    /* Storage blocked: it may show again next visit, which is harmless. */
  }
};

/**
 * The one corner where small notes live (bottom left, above the phone tab bar). Every BriefNotice and the
 * connection pill go in here, so they stack instead of covering each other or the page (user, 2026-12-09: pop-ups
 * were too big and distracting).
 */
export function cornerHost(): HTMLElement {
  let host = document.getElementById("corner-notes");
  if (!host) {
    host = document.createElement("div");
    host.id = "corner-notes";
    host.className = "corner-notes gx-layer";
    document.body.appendChild(host);
  }
  return host;
}

/**
 * A small note in the bottom corner — for things people should know once in a while ("Get the Stayblz app",
 * "Turn on notifications", "New on Stayblz"), never a banner or a dialog. Compact: one line of title plus a short
 * line, an action link, and ×.
 *
 * - `storageKey` + `everyDays`: shown at most once every N days on this device (leave out for notes whose owner
 *   decides when they show).
 * - `seconds`: goes away by itself after that long (hover/focus keeps it); 0 = stays until closed.
 * - `onClose`: called when the person closes it (× or Escape inside it).
 */
export default function BriefNotice({
  storageKey,
  everyDays = 0,
  seconds = 9,
  icon,
  title,
  children,
  onClose,
  inline = false,
}: {
  storageKey?: string;
  everyDays?: number;
  seconds?: number;
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  onClose?: () => void;
  /** Sit in the page flow instead of floating over fields and amounts. */
  inline?: boolean;
}) {
  const [open, setOpen] = useState(() => !storageKey || Date.now() - readAt(storageKey) > everyDays * 86_400_000);
  const [leaving, setLeaving] = useState(false);
  const [inlineHost, setInlineHost] = useState<HTMLElement | null>(null);
  const held = useRef(false);
  const timer = useRef(0);

  const close = (byPerson: boolean) => {
    setLeaving(true);
    window.clearTimeout(timer.current);
    window.setTimeout(() => setOpen(false), 200);
    if (byPerson) onClose?.();
  };
  const start = (ms: number) => {
    window.clearTimeout(timer.current);
    if (seconds > 0) timer.current = window.setTimeout(() => !held.current && close(false), ms);
  };
  useEffect(() => {
    if (!open || inline) return;
    const root = document.documentElement;
    const measure = () => {
      root.classList.add("has-corner-note");
      const host = document.getElementById("corner-notes");
      const box = host?.getBoundingClientRect();
      if (!host || !box || box.height < 8) return;
      const note = host.querySelector(".brief-notice");
      const height = Math.ceil((note ?? host).getBoundingClientRect().height);
      const tab = parseFloat(getComputedStyle(root).getPropertyValue("--gx-tabbar-space")) || 0;
      const covered = Math.ceil(window.innerHeight - box.top + 12);
      root.style.setProperty("--corner-note-h", `${height}px`);
      root.style.setProperty("--corner-cover", `${Math.max(covered, height + tab)}px`);
    };
    measure();
    const host = document.getElementById("corner-notes");
    const observer = new ResizeObserver(measure);
    if (host) observer.observe(host);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.setTimeout(() => {
        if (!document.querySelector(".brief-notice")) {
          root.classList.remove("has-corner-note");
          root.style.removeProperty("--corner-cover");
        }
      }, 220);
    };
  }, [open, inline]);
  useEffect(() => {
    if (!open) return;
    if (storageKey) markShown(storageKey);
    start(seconds * 1000);
    return () => window.clearTimeout(timer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!inline || !open) return;
    setInlineHost(document.getElementById("shell-note-slot"));
  }, [inline, open]);

  if (!open) return null;
  const hold = () => {
    held.current = true;
    window.clearTimeout(timer.current);
  };
  const release = () => {
    held.current = false;
    start(3500);
  };
  const host = inline ? inlineHost : cornerHost();
  if (!host) return null;
  return createPortal(
    <div
      className={`brief-notice${inline ? " is-inline" : ""}${leaving ? " is-leaving" : ""}`}
      // A note, not a live "status": it must never compete with a page's own status messages ("Profile saved.").
      role="note"
      aria-label={title.replace(/[.:]$/, "")}
      onPointerEnter={hold}
      onPointerLeave={release}
      onFocus={hold}
      onBlur={release}
      onKeyDown={(e) => {
        if (e.key === "Escape") close(true);
      }}
    >
      {icon && <span className="brief-notice-icon" aria-hidden="true">{icon}</span>}
      <p>
        <strong>{title}</strong> {children}
      </p>
      <button type="button" className="brief-notice-close" aria-label="Dismiss" onClick={() => close(true)}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      {seconds > 0 && <span className="brief-notice-timer" style={{ animationDuration: `${seconds}s` }} aria-hidden="true" />}
    </div>,
    host,
  );
}
