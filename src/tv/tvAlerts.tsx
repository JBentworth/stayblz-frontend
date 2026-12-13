import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { tvAlertsOnServer, useFeatures } from "../features/flags";
import "../components/tv/tv-alerts.css";

export type AlertKind = "any" | "track" | "horse" | "live";

export type TvAlert = {
  id: string;
  kind: AlertKind;
  targetId: string;
  label: string;
};

type Store = {
  enabled: boolean;
  alerts: TvAlert[];
  loaded: boolean;
  toast: string;
  undo: (() => void) | null;
  sheet: { kind: AlertKind; targetId: string; label: string } | null;
};

const LOCAL = "stayblz.tv-alerts";
const PENDING = "stayblz.tv-alert-pending";
const KINDS = new Set<AlertKind>(["any", "track", "horse", "live"]);

let store: Store = { enabled: true, alerts: [], loaded: false, toast: "", undo: null, sheet: null };
const listeners = new Set<() => void>();
let started = false;

let toastTimer = 0;
function emit(next: Store) {
  store = next;
  listeners.forEach((fn) => fn());
  try {
    localStorage.setItem(LOCAL, JSON.stringify({ enabled: next.enabled, alerts: next.alerts }));
  } catch {
    /* Private mode: the optimistic list still lives in memory. */
  }
  window.clearTimeout(toastTimer);
  if (next.toast) toastTimer = window.setTimeout(() => emit({ ...store, toast: "", undo: null }), 3000);
}

function readLocal(): { enabled: boolean; alerts: TvAlert[] } {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL) || "null") as { enabled?: boolean; alerts?: TvAlert[] } | null;
    return {
      enabled: raw?.enabled !== false,
      alerts: Array.isArray(raw?.alerts) ? raw.alerts.filter(isAlert) : [],
    };
  } catch {
    return { enabled: true, alerts: [] };
  }
}

function isAlert(value: unknown): value is TvAlert {
  if (!value || typeof value !== "object") return false;
  const row = value as TvAlert;
  return KINDS.has(row.kind) && typeof row.targetId === "string" && typeof row.label === "string" && typeof row.id === "string";
}

function parseMine(body: unknown) {
  const row = body && typeof body === "object" ? (body as { enabled?: boolean; alerts?: unknown }) : {};
  const alerts = Array.isArray(row.alerts) ? row.alerts.filter(isAlert) : [];
  return { enabled: row.enabled !== false, alerts };
}

function missing(error: unknown) {
  return error instanceof ApiError && (error.status === 404 || error.status === 501);
}

export function ensureTvAlerts() {
  if (started) return;
  started = true;
  const local = readLocal();
  emit({ ...store, ...local, loaded: true });
  if (!tvAlertsOnServer()) return;
  api.get<unknown>("/api/tv/alerts/mine").then((body) => {
    emit({ ...store, ...parseMine(body), loaded: true, toast: store.toast, undo: store.undo, sheet: store.sheet });
  }).catch((error) => {
    emit({ ...store, ...(missing(error) ? local : { enabled: true, alerts: [] }), loaded: true });
  });
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useTvAlertStore() {
  const flags = useFeatures();
  useEffect(() => {
    if (flags.tvAlerts) ensureTvAlerts();
  }, [flags.tvAlerts]);
  return useSyncExternalStore(subscribe, () => store, () => store);
}

function same(alert: TvAlert, kind: AlertKind, targetId: string) {
  return alert.kind === kind && alert.targetId === targetId;
}

export function useTvAlertToggle() {
  const { user, loading } = useAuth();
  const flags = useFeatures();
  const snapshot = useTvAlertStore();

  async function toggle(kind: AlertKind, targetId: string, label: string) {
    if (!flags.tvAlerts || loading) return;
    if (!user) {
      const pending = { kind, targetId, label };
      try { sessionStorage.setItem(PENDING, JSON.stringify(pending)); } catch { /* ignore */ }
      emit({ ...store, sheet: pending });
      return;
    }
    const current = store.alerts.find((alert) => same(alert, kind, targetId));
    const previous = store.alerts;
    if (current) {
      emit({
        ...store,
        alerts: previous.filter((alert) => !same(alert, kind, targetId)),
        toast: "Alert off",
        undo: () => { void toggle(kind, targetId, label); },
      });
      if (!tvAlertsOnServer()) return;
      try {
        await api.delete(`/api/tv/alerts?kind=${encodeURIComponent(kind)}&targetId=${encodeURIComponent(targetId)}`);
      } catch (error) {
        if (!missing(error)) emit({ ...store, alerts: previous, toast: "That alert could not be saved.", undo: null });
      }
      return;
    }
    const optimistic: TvAlert = { id: `local-${kind}-${targetId}`, kind, targetId, label };
    emit({
      ...store,
      alerts: [...previous, optimistic],
      toast: "We'll alert you",
      undo: () => { void toggle(kind, targetId, label); },
    });
    if (!tvAlertsOnServer()) return;
    try {
      const body = await api.post<{ alert?: unknown }>("/api/tv/alerts", { kind, targetId, label });
      const saved = isAlert(body.alert) ? body.alert : optimistic;
      emit({ ...store, alerts: [...store.alerts.filter((alert) => !same(alert, kind, targetId)), saved] });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        try { sessionStorage.setItem(PENDING, JSON.stringify({ kind, targetId, label })); } catch { /* ignore */ }
        emit({ ...store, alerts: previous, toast: "", undo: null, sheet: { kind, targetId, label } });
        return;
      }
      if (!missing(error)) emit({ ...store, alerts: previous, toast: "That alert could not be saved.", undo: null });
    }
  }

  async function setEnabled(enabled: boolean) {
    if (!flags.tvAlerts) return;
    const previous = store.enabled;
    emit({ ...store, enabled, toast: enabled ? "We'll alert you" : "TV alerts are off", undo: () => { void setEnabled(previous); } });
    if (!tvAlertsOnServer()) return;
    try {
      await api.post("/api/tv/alerts", { kind: "master", enabled });
    } catch (error) {
      if (!missing(error)) emit({ ...store, enabled: previous, toast: "That setting could not be saved.", undo: null });
    }
  }

  return {
    enabled: snapshot.enabled,
    ready: flags.tvAlerts,
    on: (kind: AlertKind, targetId: string) => snapshot.enabled && snapshot.alerts.some((alert) => same(alert, kind, targetId)),
    toggle,
    setEnabled,
  };
}

/** After sign-in, create the alert they asked for on the previous page. */
export function usePendingTvAlert() {
  const { user } = useAuth();
  const { toggle, ready } = useTvAlertToggle();
  useEffect(() => {
    if (!user || !ready) return;
    let raw = "";
    try { raw = sessionStorage.getItem(PENDING) || ""; } catch { return; }
    if (!raw) return;
    try { sessionStorage.removeItem(PENDING); } catch { /* ignore */ }
    try {
      const pending = JSON.parse(raw) as { kind?: AlertKind; targetId?: string; label?: string };
      if (!pending.kind || !KINDS.has(pending.kind) || typeof pending.targetId !== "string") return;
      void toggle(pending.kind, pending.targetId, pending.label || pending.targetId || "this");
    } catch {
      /* A bad pending value is dropped. */
    }
  }, [user, ready, toggle]);
}

export function AlertBell({
  kind,
  targetId,
  label,
  children,
  quiet = false,
  className = "",
}: {
  kind: AlertKind;
  targetId: string;
  label: string;
  children?: ReactNode;
  /** Icon only. The name is still announced. */
  quiet?: boolean;
  className?: string;
}) {
  const { ready, on, toggle } = useTvAlertToggle();
  if (!ready) return null;
  const pressed = on(kind, targetId);
  const offLabel = children ?? (kind === "horse"
    ? `Alert me when ${label} has a new workout`
    : kind === "any"
      ? "Alert me when anything goes live"
      : "Alert me");
  return (
    <button
      type="button"
      className={`tv-bell${pressed ? " is-on" : ""}${quiet ? " is-quiet" : ""}${className ? ` ${className}` : ""}`}
      aria-pressed={pressed}
      aria-label={pressed ? "Alerts on" : String(offLabel)}
      onClick={(event) => { event.stopPropagation(); void toggle(kind, targetId, label); }}
    >
      {pressed ? <span className="tv-bell-check" aria-hidden="true">✓</span> : <BellIcon filled={false} />}
      {!quiet && <span>{pressed ? "Alerts on" : offLabel}</span>}
    </button>
  );
}

export function AlertHost() {
  const snapshot = useTvAlertStore();
  const { pathname, search } = useLocation();
  usePendingTvAlert();
  const destination = `${pathname}${search}`;
  return (
    <>
      {snapshot.toast && (
        <div className="tv-alert-toast gx-glass" role="status">
          <p>{snapshot.toast}</p>
          {snapshot.undo && <button type="button" onClick={() => snapshot.undo?.()}>Undo</button>}
        </div>
      )}
      {snapshot.sheet && createPortal(
        <div className="tv-alert-sheet gx-layer" role="dialog" aria-modal="true" aria-labelledby="tv-alert-sign-title" data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"}>
          <div className="gx-glass">
            <h2 id="tv-alert-sign-title">Sign in to get this alert</h2>
            <p>We'll bring you back to {snapshot.sheet.label} and turn it on.</p>
            <Link className="cm-btn cm-btn-primary" to="/login" state={{ destination }}>Sign in</Link>
            <button type="button" className="cm-btn" onClick={() => emit({ ...store, sheet: null })}>Not now</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function BellIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 7H3s3 0 3-7"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M10 19a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
