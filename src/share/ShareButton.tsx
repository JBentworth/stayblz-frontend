import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { prefersNativeShare, shareTargets, shareTitle, shareUrl, type ShareNetwork } from "./links";
import { recordShare } from "./recordShare";
import { ShareMark } from "./shareMarks";

/**
 * Share a public feed post. Phones with a system share sheet use that.
 * Everyone else gets Facebook, X, LinkedIn, WhatsApp, text, email, and copy.
 */
export function ShareButton({
  postId,
  sharerId,
  authorName,
  horseName,
  text,
  count = 0,
  onCount,
}: {
  postId: string;
  sharerId: string;
  authorName: string;
  horseName?: string | null;
  text: string;
  count?: number;
  onCount?: (shares: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const title = shareTitle(authorName, horseName);

  useLayoutEffect(() => {
    const anchor = buttonRef.current;
    const menu = menuRef.current;
    if (!open || !anchor || !menu) return;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const width = menu.offsetWidth;
      const height = menu.offsetHeight;
      const padX = 8;
      const topPad = 76;
      const bottomPad = window.innerWidth <= 820 ? 96 : 12;
      let left = rect.right - width;
      left = Math.max(padX, Math.min(left, window.innerWidth - width - padX));
      let top = rect.top - height - 8;
      if (top < topPad) top = Math.min(rect.bottom + 8, window.innerHeight - height - bottomPad);
      top = Math.max(topPad, Math.min(top, window.innerHeight - height - bottomPad));
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, note]);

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

  async function counted(network: ShareNetwork) {
    const result = await recordShare(postId, network);
    if (!result.ok) return;
    onCount?.(result.shares ?? count + 1);
  }

  async function native() {
    if (!navigator.share) {
      setOpen(true);
      return;
    }
    const url = shareUrl(postId, sharerId, "native");
    try {
      await navigator.share({ title, text: text.trim().slice(0, 180) || title, url });
      await counted("native");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setOpen(true);
    }
  }

  async function copy(url: string) {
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
    setNote(ok ? "Link copied" : "Couldn't copy the link");
    if (ok) await counted("copy");
  }

  const targets = shareTargets(postId, sharerId, authorName, horseName, text);

  return (
    <div className="cm-share">
      <button
        ref={buttonRef}
        type="button"
        className="cm-action"
        aria-label="Share"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          if (prefersNativeShare()) {
            void native();
            return;
          }
          setNote("");
          setOpen((value) => !value);
        }}
      >
        <ShareIcon />
        {count > 0 && <span aria-hidden="true">{count}</span>}
      </button>
      {open &&
        createPortal(
          <>
            <div className="cm-share-scrim" onClick={() => setOpen(false)} />
            <div
              ref={menuRef}
              className="cm-share-menu gx-layer gx-glass"
              role="menu"
              aria-label="Share this post"
              style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden" }}
            >
              {targets.map((item) =>
                item.id === "copy" ? (
                  <button key={item.id} type="button" role="menuitem" onClick={() => void copy(item.href)}>
                    <span className="cm-share-mark" aria-hidden="true"><ShareMark id={item.id} /></span>
                    <span>{note || item.label}</span>
                  </button>
                ) : (
                  <a
                    key={item.id}
                    role="menuitem"
                    href={item.href}
                    {...(item.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    onClick={() => {
                      void counted(item.id);
                      setOpen(false);
                    }}
                  >
                    <span className="cm-share-mark" aria-hidden="true"><ShareMark id={item.id} /></span>
                    <span>{item.label}</span>
                  </a>
                ),
              )}
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}

function ShareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7" />
    </svg>
  );
}
