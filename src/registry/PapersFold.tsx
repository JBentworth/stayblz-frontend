import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import "./papers.css";

const OPEN = "stayblz.papers.open";

function readOpen(key: string) {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeOpen(key: string, open: boolean) {
  try {
    localStorage.setItem(key, open ? "1" : "0");
  } catch {
    /* This browser is not keeping the choice. */
  }
}

/** One glass row for registration and papers. Closed until this browser opens it. */
export default function PapersFold({
  status,
  action,
  storePapers = false,
  children,
}: {
  status: string;
  action?: ReactNode;
  storePapers?: boolean;
  children: ReactNode;
}) {
  const { hash } = useLocation();
  const [open, setOpen] = useState(() => readOpen(OPEN) || (typeof window !== "undefined" && window.location.hash === "#horse-documents"));

  useEffect(() => {
    if (hash === "#horse-documents") {
      setOpen(true);
      writeOpen(OPEN, true);
    }
  }, [hash]);

  function toggle() {
    setOpen((cur) => {
      const next = !cur;
      writeOpen(OPEN, next);
      return next;
    });
  }

  return (
    <section className="papers gx-glass" id="horse-documents" aria-labelledby="papers-title">
      <div className="papers-summary">
        <button type="button" className="papers-toggle" aria-expanded={open} aria-controls="papers-panel" onClick={toggle}>
          <span className="papers-copy">
            <strong id="papers-title">Registration &amp; papers</strong>
            <small>{status}</small>
          </span>
          <span className={`papers-chevron${open ? " is-open" : ""}`} aria-hidden="true" />
        </button>
        {action}
      </div>
      <div className={`papers-panel${open ? " is-open" : ""}`} id="papers-panel">
        <div className="papers-panel-inner">
          {storePapers ? (
            <p className="papers-store-link">
              <a href="#horse-papers">Upload and store papers</a>
            </p>
          ) : null}
          {children}
        </div>
      </div>
    </section>
  );
}

/** A nested row inside Registration & papers. Closed until this browser opens it. */
export function PapersRow({ storageKey, title, children }: { storageKey: string; title: string; children: ReactNode }) {
  const key = `stayblz.papers.${storageKey}`;
  const panelId = `papers-${storageKey}`;
  const [open, setOpen] = useState(() => readOpen(key));

  function toggle() {
    setOpen((cur) => {
      const next = !cur;
      writeOpen(key, next);
      return next;
    });
  }

  return (
    <div className="papers-row">
      <button type="button" className="papers-toggle" aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        <span className="papers-copy"><strong>{title}</strong></span>
        <span className={`papers-chevron${open ? " is-open" : ""}`} aria-hidden="true" />
      </button>
      <div className={`papers-panel${open ? " is-open" : ""}`} id={panelId}>
        <div className="papers-panel-inner">{children}</div>
      </div>
    </div>
  );
}
