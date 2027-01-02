import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "../components/ui/DialogHead";

export default function WatchSheet({
  title,
  kicker,
  onClose,
  footer,
  children,
  testId,
  stacked = false,
}: {
  title: string;
  kicker?: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  testId?: string;
  stacked?: boolean;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previousBody = document.body.style.overflow;
    const previousHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      const layers = document.querySelectorAll(".bw-sheet-overlay, .bw-snap-viewer");
      if (layers[layers.length - 1] !== overlay.current) return;
      if (event.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    dialog.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousHtml;
    };
  }, []);

  return createPortal(
    <div
      className={`bw-sheet-overlay gx-layer${stacked ? " is-stacked" : ""}`}
      ref={overlay}
      onClick={onClose}
    >
      <div
        className="bw-sheet"
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-testid={testId}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="bw-sheet-head">
          <div className="bw-sheet-head-text">
            {kicker ? <p className="bw-kicker">{kicker}</p> : null}
            <h2>{title}</h2>
          </div>
          <button type="button" className="bw-sheet-close" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </header>
        <div className="bw-sheet-body" data-testid="barn-watch-sheet-body">
          {children}
        </div>
        {footer ? <footer className="bw-sheet-foot">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}
