import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import usePublicMotion from "../components/usePublicMotion";
import { ERROR_GUIDE } from "../components/status/errorGuide";
import SpeedCheck from "../components/status/SpeedCheck";
import type { ServerSide } from "../components/status/speedMeasure";
import { API_BASE } from "../api";
import { netStatus } from "../netStatus";
import { APP_BUILD, VERSION_LABEL, VERSION_TITLE } from "../version";
import { useAuth } from "../auth";
import { statusHeadline } from "../components/status/statusHeadline";
import "./landing.css";
import "./service-status.css";
import { fmtTime } from "../appTime";

type Server = "checking" | "up" | "slow" | "down";
interface Check {
  server: Server;
  ms: number | null;
  database: "ok" | "slow" | "down" | null;
  uptimeSeconds: number | null;
  notice: string | null;
  /** Phone and computer alerts while Stayblz is closed (Web Push); null = older server. */
  pushAlerts: "on" | "off" | null;
  /** Stayblz Paddock's call relay (calls between phone/office networks); null = older server. */
  callRelay?: "on" | "off" | "failing" | null;
  /** The server's own timings, for the speed check. */
  side: ServerSide;
  at: number;
  ok: boolean | null;
  stallionsState: string | null;
  claimGameState: string | null;
}
const NO_SIDE: ServerSide = { database: null, databaseMs: null, typicalMs: null, slowMs: null, busyMs: null, errorPercent: null };
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

const SLOW_MS = 3000;

/** One live check: /api/status, timed. Plain fetch, so a failure here doesn't raise the site-wide notice twice. */
async function checkStatus(): Promise<Check> {
  const started = performance.now();
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), 15_000);
  try {
    const res = await fetch(`${API_BASE}/api/status`, { cache: "no-store", credentials: "omit", signal: stop.signal });
    const ms = Math.round(performance.now() - started);
    const data = res.ok ? await res.json().catch(() => null) : null;
    if (!data?.ok) return { server: "down", ms: null, database: null, uptimeSeconds: null, notice: null, pushAlerts: null, side: NO_SIDE, at: Date.now(), ok: data?.ok === false ? false : null, stallionsState: null, claimGameState: null };
    netStatus.reachable();
    const database = ["ok", "slow", "down"].includes(data.database) ? data.database : null;
    // A handful of requests (a quiet hour, or the minute after a restart) says nothing about the server's speed.
    const enough = (num(data.speed?.requests) ?? 0) >= 8;
    return {
      server: ms > SLOW_MS ? "slow" : "up",
      ms,
      database,
      uptimeSeconds: typeof data.uptimeSeconds === "number" ? data.uptimeSeconds : null,
      notice: typeof data.notice === "string" && data.notice.trim() ? data.notice.trim() : null,
      pushAlerts: data.pushAlerts === "on" || data.pushAlerts === "off" ? data.pushAlerts : null,
      callRelay: ["on", "off", "failing"].includes(data.callRelay) ? data.callRelay : null,
      side: {
        database,
        databaseMs: num(data.databaseMs),
        typicalMs: enough ? num(data.speed?.typicalMs) : null,
        slowMs: enough ? num(data.speed?.slowMs) : null,
        busyMs: num(data.speed?.busyMs),
        errorPercent: num(data.speed?.errorPercent),
      },
      at: Date.now(),
      ok: true,
      stallionsState: typeof data.stallions?.state === "string" ? data.stallions.state : null,
      claimGameState: typeof data.claimGame?.state === "string" ? data.claimGame.state : null,
    };
  } catch {
    return { server: "down", ms: null, database: null, uptimeSeconds: null, notice: null, pushAlerts: null, side: NO_SIDE, at: Date.now(), ok: null, stallionsState: null, claimGameState: null };
  } finally {
    window.clearTimeout(timer);
  }
}

const seconds = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
function ago(totalSeconds: number) {
  if (totalSeconds < 90) return "less than 2 minutes ago";
  if (totalSeconds < 5400) return `${Math.round(totalSeconds / 60)} minutes ago`;
  if (totalSeconds < 172_800) return `${Math.round(totalSeconds / 3600)} hours ago`;
  return `${Math.round(totalSeconds / 86_400)} days ago`;
}

/** Clears this device's saved copies of Stayblz's files and reloads. Sign-in and notifications stay as they are. */
async function refreshApp() {
  try {
    if ("caches" in window) await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
    const registrations = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(registrations.map((r) => r.update().catch(() => undefined)));
  } catch {
    /* reload anyway */
  }
  window.location.reload();
}

/**
 * Service status (/status, signed in or out): a live check of your connection, the Stayblz server and its database,
 * the team's notice when there is one, what each message on the site means, and ways to get unstuck.
 */
export default function ServiceStatus() {
  const pageRef = usePublicMotion();
  const { user } = useAuth();
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  const [check, setCheck] = useState<Check>({ server: "checking", ms: null, database: null, uptimeSeconds: null, notice: null, pushAlerts: null, side: NO_SIDE, at: 0, ok: null, stallionsState: null, claimGameState: null });
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [apiBuild, setApiBuild] = useState("");
  const latest = useRef(0);

  const run = useCallback(async () => {
    const id = ++latest.current;
    setBusy(true);
    const result = await checkStatus();
    if (id !== latest.current) return; // a newer check started
    setCheck(result);
    void fetch(`${API_BASE}/api/health`, { cache: "no-store", credentials: "omit" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (id !== latest.current) return;
        const version = body && typeof body.version === "string" ? body.version.trim() : "";
        setApiBuild(version);
      })
      .catch(() => {
        if (id === latest.current) setApiBuild("");
      });
    setBusy(false);
  }, []);

  useEffect(() => {
    void run();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void run(), 30_000);
    const up = () => {
      setOnline(true);
      void run();
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, [run]);

  const overall = statusHeadline({ online, server: check.server, database: check.database, ok: check.ok, side: check.side, stallionsState: check.stallionsState, claimGameState: check.claimGameState });

  const serverText =
    check.server === "checking"
      ? "Checking…"
      : check.server === "down"
        ? "Not answering"
        : `${check.server === "slow" ? "Slow" : "Answering"} · ${seconds(check.ms ?? 0)}`;
  const databaseText =
    check.server === "down" || check.server === "checking" || !check.database
      ? "Unknown until the server answers"
      : { ok: "Working", slow: "Slow", down: "Having trouble" }[check.database];
  const restartedRecently = check.uptimeSeconds !== null && check.uptimeSeconds < 900;

  return (
    <div className="landing gx-layer gx-public" id="top" ref={pageRef}>
      <a className="ld-skip" href="#status-main">
        Skip to status
      </a>
      <PublicHeader />
      <main className="svc-main" id="status-main">
        <BackButton className="legal-back public-back" signedIn={!!user} />
        <header className="svc-intro">
          <span className="ld-kicker">SERVICE STATUS / STAYBLZ</span>
          <h1>Is Stayblz working?</h1>
          <p>A live check between you and Stayblz, a speed check that tells whether it's your internet or us, and what each message on the site means.</p>
        </header>

        <section className={`svc-card svc-live is-${overall.tone}`} aria-labelledby="svc-now">
          <div className="svc-verdict" role="status" aria-live="polite">
            <span className="svc-light" aria-hidden="true" />
            <div>
              <h2 id="svc-now">{overall.title}</h2>
              <p>{overall.text}</p>
            </div>
          </div>
          {check.notice && (
            <p className="svc-notice">
              <strong>From the Stayblz team:</strong> {check.notice}
            </p>
          )}
          <dl className="svc-rows">
            <div>
              <dt>Your connection</dt>
              <dd className={online ? "is-good" : "is-bad"}>{online ? "Online" : "Offline"}</dd>
            </div>
            <div>
              <dt>Stayblz server</dt>
              <dd className={check.server === "up" ? "is-good" : check.server === "slow" ? "is-warn" : check.server === "down" ? "is-bad" : ""}>
                {serverText}
              </dd>
            </div>
            <div>
              <dt>Database</dt>
              <dd className={check.database === "ok" && check.server !== "down" ? "is-good" : check.database === "slow" ? "is-warn" : check.database === "down" ? "is-bad" : ""}>
                {databaseText}
              </dd>
            </div>
            {check.pushAlerts && check.server !== "down" && (
              <div>
                <dt>Alerts while Stayblz is closed</dt>
                <dd className={check.pushAlerts === "on" ? "is-good" : "is-warn"}>
                  {check.pushAlerts === "on" ? "Working" : "Paused: alerts still show in the bell and while Stayblz is open"}
                </dd>
              </div>
            )}
            {check.callRelay && check.server !== "down" && (
              <div>
                <dt>Paddock calls on any network</dt>
                <dd className={check.callRelay === "on" ? "is-good" : "is-warn"}>
                  {check.callRelay === "on" ? "Working" : "Limited: calls between some phone or office networks may not connect"}
                </dd>
              </div>
            )}
          </dl>
          <div className="svc-foot">
            <span>
              {check.at ? `Checked at ${fmtTime(check.at, { hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "short" })}` : "Not checked yet"}
              {restartedRecently && check.server !== "down" && ` · The server restarted ${ago(check.uptimeSeconds ?? 0)}`}
            </span>
            <button type="button" className="btn btn-quiet" onClick={() => void run()} disabled={busy}>
              {busy ? "Checking…" : "Check again"}
            </button>
          </div>
        </section>

        <SpeedCheck online={online} server={check.side} serverKnown={check.server === "up" || check.server === "slow"} />

        <section className="svc-card" aria-labelledby="svc-guide">
          <h2 id="svc-guide">What the messages mean</h2>
          <dl className="svc-guide">
            {ERROR_GUIDE.map((entry) => (
              <div key={entry.id} id={`message-${entry.id}`}>
                <dt>“{entry.title}”</dt>
                <dd>
                  <p>{entry.meaning}</p>
                  <p className="svc-todo">
                    <span>What to do:</span> {entry.todo}
                  </p>
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="svc-card" aria-labelledby="svc-stuck">
          <h2 id="svc-stuck">Still stuck?</h2>
          <ol className="svc-steps">
            <li>
              <strong>Reload the page.</strong> It fixes most one-off problems.
              <button type="button" className="btn btn-quiet" onClick={() => window.location.reload()}>
                Reload
              </button>
            </li>
            <li>
              <strong>Refresh the app.</strong> Clears this device's saved copy of Stayblz's files and loads the newest version. You
              stay logged in and your notifications stay on.
              <button
                type="button"
                className="btn btn-quiet"
                disabled={refreshing}
                onClick={() => {
                  setRefreshing(true);
                  void refreshApp();
                }}
              >
                {refreshing ? "Refreshing…" : "Refresh the app"}
              </button>
            </li>
            <li>
              <strong>Check what's new.</strong> Planned changes and fixes are posted on <Link to="/updates">Updates</Link>. Common
              questions are in <Link to="/faq">Help &amp; FAQ</Link>.
            </li>
          </ol>
          <p className="svc-version" title={VERSION_TITLE}>
            Stayblz {VERSION_LABEL} · app build {APP_BUILD}
            {apiBuild ? ` · API build ${apiBuild}` : ""}
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
