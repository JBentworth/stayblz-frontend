import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SHARE_ORIGIN } from "./links";
import { ShareMark } from "./shareMarks";

type HorseShare = {
  id: string;
  name: string;
  sire?: string | null;
  dam?: string | null;
  visibility?: string | null;
};

/** The public profile address. Crawlers and share sheets both use this host. */
export function horseProfileUrl(id: string) {
  return `${SHARE_ORIGIN}/community/horses/${encodeURIComponent(id)}`;
}

/** "<Name> · <Sire> x <Dam> on Stayblz". A missing parent is left out. "Unknown" is never printed. */
export function horseShareText(horse: Pick<HorseShare, "name" | "sire" | "dam">) {
  const known = (value?: string | null) => {
    const text = value?.trim() ?? "";
    return text && !/^unknown$/i.test(text) ? text : "";
  };
  const cross = [known(horse.sire), known(horse.dam)].filter(Boolean).join(" x ");
  return cross ? `${horse.name} · ${cross} on Stayblz` : `${horse.name} on Stayblz`;
}

function enc(value: string) {
  return encodeURIComponent(value);
}

/** Phones with a system share sheet use it. A desktop, or a failed share, uses the Stayblz menu. */
function wantsNativeShare() {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  try {
    return window.matchMedia("(max-width: 900px)").matches;
  } catch {
    return false;
  }
}

export function HorseProfileShare({ horse, appearance }: { horse: HorseShare; appearance: "button" | "icon" }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const text = horseShareText(horse);
  const url = horseProfileUrl(horse.id);
  const privateProfile = String(horse.visibility ?? "").toLowerCase() === "private";
  const message = `${text} ${url}`;

  const targets = [
    { id: "copy" as const, label: "Copy link", href: url },
    { id: "sms" as const, label: "Text message", href: `sms:?&body=${enc(message)}` },
    { id: "facebook" as const, label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`, external: true },
    { id: "x" as const, label: "X", href: `https://x.com/intent/post?url=${enc(url)}&text=${enc(text)}`, external: true },
    { id: "whatsapp" as const, label: "WhatsApp", href: `https://wa.me/?text=${enc(message)}`, external: true },
    { id: "email" as const, label: "Email", href: `mailto:?subject=${enc(horse.name)}&body=${enc(message)}` },
  ];

  useLayoutEffect(() => {
    const anchor = buttonRef.current;
    const menu = menuRef.current;
    if (!open || !anchor || !menu) return;
    const place = () => {
      if (window.matchMedia("(max-width: 900px)").matches) {
        setPos(null);
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const width = menu.offsetWidth;
      const height = menu.offsetHeight;
      let left = rect.left;
      left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
      let top = rect.bottom + 8;
      if (top + height > window.innerHeight - 12) top = Math.max(12, rect.top - height - 8);
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, toast]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    menuRef.current?.querySelector<HTMLElement>("[role='menuitem']")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function native() {
    if (!navigator.share) {
      setOpen(true);
      return;
    }
    try {
      await navigator.share({ title: horse.name, text, url });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setOpen(true);
    }
  }

  async function copy() {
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
    setToast(ok ? "Link copied" : "Couldn't copy the link");
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={appearance === "icon" ? "cm-icon-btn hp-share-icon" : "cm-btn hp-share-btn"}
        aria-label={`Share ${horse.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          if (wantsNativeShare()) {
            void native();
            return;
          }
          setOpen((value) => !value);
        }}
      >
        {appearance === "icon" ? <ShareGlyph /> : "Share"}
      </button>
      {open && createPortal(
        <>
          <div className="cm-share-scrim" onClick={() => setOpen(false)} />
          <div
            ref={menuRef}
            className="hp-share-menu gx-glass"
            role="menu"
            aria-labelledby={titleId}
            style={pos ? { top: pos.top, left: pos.left } : undefined}
          >
            <p id={titleId} className="hp-share-title">Share {horse.name}</p>
            {privateProfile && <p className="hp-share-note">Only people with access can open this link.</p>}
            {targets.map((item) => item.id === "copy" ? (
              <button key={item.id} type="button" role="menuitem" onClick={() => void copy()}>
                <span className="cm-share-mark" aria-hidden="true"><ShareMark id="copy" /></span>
                <span>{item.label}</span>
              </button>
            ) : (
              <a
                key={item.id}
                role="menuitem"
                href={item.href}
                {...(item.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                onClick={() => setOpen(false)}
              >
                <span className="cm-share-mark" aria-hidden="true"><ShareMark id={item.id} /></span>
                <span>{item.label}</span>
              </a>
            ))}
          </div>
        </>,
        document.body,
      )}
      {toast && createPortal(<p className="hp-share-toast gx-glass" role="status">{toast}</p>, document.body)}
    </>
  );
}

function ShareGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7" />
    </svg>
  );
}
