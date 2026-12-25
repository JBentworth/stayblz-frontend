import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import Brand from "../Brand";
import { PublicAmbient } from "../PublicHeader";
import { netStatus } from "../../netStatus";
import { VERSION_LABEL } from "../../version";
import "./status.css";
import { fmtTime } from "../../appTime";
import { reloadAppForUpdate } from "../../staleBuild";

export type StatusKind =
  | "not-found"
  | "error"
  | "offline"
  | "server"
  | "unavailable"
  | "restricted"
  | "outdated"
  | "notice"
  | "done";

const copy: Record<StatusKind, { code: string; title: string; message: string }> = {
  "not-found": {
    code: "404",
    title: "This page isn't on the card",
    message: "The link may be old, mistyped, or the page has moved. Try one of the links below.",
  },
  error: {
    code: "Error",
    title: "Something went wrong",
    message: "This page hit a problem on our side. Trying again usually fixes it. Your account and saved work are safe.",
  },
  offline: {
    code: "Offline",
    title: "You're offline",
    message: "Stayblz needs an internet connection. Check your Wi-Fi or mobile data. This page opens by itself when you're back online.",
  },
  server: {
    code: "503",
    title: "Stayblz isn't answering right now",
    message: "Your internet is fine; our server didn't answer. It is usually back within a minute, and this page opens by itself when it is.",
  },
  unavailable: {
    code: "Soon",
    title: "Not available yet",
    message: "This feature isn't switched on yet.",
  },
  outdated: {
    code: "New",
    title: "A newer version of Stayblz is ready",
    message: "Stayblz was updated while this page was open, so part of it couldn't load. Reload to get the latest version. Your account and saved work are safe.",
  },
  notice: { code: "Note", title: "Please check", message: "" },
  done: { code: "Done", title: "All done", message: "" },
  restricted: {
    code: "403",
    title: "You don't have access to this",
    message: "This page belongs to a different role, stable or plan. If you think you should have access, ask its owner.",
  },
};

/** One line drawing per situation, in the page's own ink (no pictures to download). */
const ICONS: Record<StatusKind, ReactNode> = {
  "not-found": (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
    </>
  ),
  error: (
    <>
      <path d="M12 3 2.5 19.5h19L12 3Z" />
      <path d="M12 10v4.5M12 17.2v.3" />
    </>
  ),
  offline: (
    <>
      <path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.3-2.6M19 13a10 10 0 0 0-5.4-2.9M2 9.5a15 15 0 0 1 4.6-3M22 9.5a15 15 0 0 0-10.6-4" />
      <path d="M12 20v.3" />
    </>
  ),
  server: (
    <>
      <rect x="3.5" y="4" width="17" height="6.5" rx="2" />
      <rect x="3.5" y="13.5" width="17" height="6.5" rx="2" />
      <path d="M7 7.2v.2M7 16.7v.2" />
    </>
  ),
  unavailable: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.2 2" />
    </>
  ),
  restricted: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  outdated: (
    <>
      <path d="M20 5v5h-5" />
      <path d="M19.5 10A8 8 0 1 0 20 14" />
    </>
  ),
  notice: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16v.3" />
    </>
  ),
  done: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.5 2.8 2.8L16.2 9.5" />
    </>
  ),
};

interface Props {
  kind: StatusKind;
  title?: string;
  message?: string;
  /** Inside the signed-in layout the page sits in the content area; otherwise it is a full page. */
  standalone?: boolean;
  actions?: ReactNode;
  /** "Try again" without reloading the whole app (the error boundary draws the page again). */
  onRetry?: () => void;
}

/**
 * While offline or while the server isn't answering, keep checking and carry on by itself the moment it works
 * again, so nobody sits on an error page pressing Reload.
 */
function useComeBack(kind: StatusKind, retry: () => void) {
  const [checks, setChecks] = useState(0);
  useEffect(() => {
    if (kind !== "offline" && kind !== "server") return;
    let stopped = false;
    const attempt = async () => {
      if (stopped || navigator.onLine === false) return;
      const up = await netStatus.checkNow();
      if (stopped) return;
      setChecks((n) => n + 1);
      if (up) retry();
    };
    const online = () => void attempt();
    window.addEventListener("online", online);
    const timer = window.setInterval(() => document.visibilityState === "visible" && void attempt(), 6000);
    return () => {
      stopped = true;
      window.removeEventListener("online", online);
      window.clearInterval(timer);
    };
  }, [kind, retry]);
  return checks;
}

const reload = () => window.location.reload();
const reloadUpdatedApp = () => void reloadAppForUpdate();

/** One friendly page for every "this can't be shown" situation. Never shows technical details. */
export default function StatusPage({ kind, title, message, standalone, actions, onRetry }: Props) {
  const text = copy[kind];
  const navigate = useNavigate();
  const retry = onRetry ?? reload;
  const checks = useComeBack(kind, retry);
  const waiting = kind === "offline" || kind === "server";
  const body = (
    <section className={`status-card gx-glass status-${kind}`} aria-labelledby="status-title">
      <span className="status-badge" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          {ICONS[kind]}
        </svg>
      </span>
      <span className="status-code" aria-hidden="true">
        {text.code}
      </span>
      <h1 id="status-title">{title ?? text.title}</h1>
      <p>{message ?? text.message}</p>
      {waiting && !actions && (
        <p className="status-live" role="status" aria-live="polite">
          <span className="status-live-dot" aria-hidden="true" />
          {kind === "offline" ? "Waiting for your connection…" : checks > 0 ? "Still checking every few seconds…" : "Checking again…"}
        </p>
      )}
      <div className="status-actions">
        {actions ?? (
          <>
            {kind === "not-found" || kind === "restricted" || kind === "unavailable" ? (
              <Link className="btn btn-primary status-primary" to="/">
                Go to the home page
              </Link>
            ) : (
              <button type="button" className="btn btn-primary status-primary" onClick={kind === "outdated" ? reloadUpdatedApp : retry}>
                {kind === "outdated" ? "Reload" : "Try again"}
              </button>
            )}
            {(kind === "not-found" || kind === "restricted" || kind === "error") && window.history.length > 1 && (
              <button type="button" className="btn btn-quiet" onClick={() => navigate(-1)}>
                Go back
              </button>
            )}
            {/* Something failed: the status page tells whether it's this device's internet or Stayblz. */}
            {kind === "error" || kind === "server" || kind === "offline" ? (
              <Link className="btn btn-quiet" to="/status">
                Check status &amp; speed
              </Link>
            ) : (
              <Link className="btn btn-quiet" to="/updates">
                Check Updates
              </Link>
            )}
            <Link className="btn btn-quiet" to="/faq">
              Help &amp; FAQ
            </Link>
          </>
        )}
      </div>
      {kind === "error" && (
        <p className="status-ref">
          If you tell us about this, mention: {window.location.pathname} ·{" "}
          {fmtTime(Date.now(), { hour: "numeric", minute: "2-digit", timeZoneName: "short" })} · {VERSION_LABEL}
        </p>
      )}
    </section>
  );
  if (!standalone) return <div className="status-inline">{body}</div>;
  return (
    <div className="status-shell gx-layer gx-public">
      <PublicAmbient />
      <header className="status-head">
        <Link to="/" className="status-brand" aria-label="Stayblz home">
          <Brand />
          <strong>
            STAYBLZ<span>.</span>
          </strong>
        </Link>
      </header>
      <main className="status-main">{body}</main>
    </div>
  );
}
