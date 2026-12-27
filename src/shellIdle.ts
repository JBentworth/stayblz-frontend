import { whenRouteReady } from "./routeReady";

/** Run non-critical shell work after the current route has a chance to start its own data calls. */
export function afterShellIdle(run: () => void, timeoutMs = 400): () => void {
  let cancelled = false;
  let idleId = 0;
  let timer = 0;
  let stopReady = () => undefined as void;
  const go = () => {
    if (!cancelled) run();
  };
  const scheduleIdle = () => {
    if (cancelled) return;
    const ric = window.requestIdleCallback;
    if (typeof ric === "function") idleId = ric.call(window, go, { timeout: timeoutMs });
    else timer = window.setTimeout(go, Math.min(timeoutMs, 200));
  };
  stopReady = whenRouteReady(() => {
    if (cancelled) return;
    timer = window.setTimeout(scheduleIdle, 0);
  });
  return () => {
    cancelled = true;
    stopReady();
    window.clearTimeout(timer);
    if (idleId && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
  };
}

/**
 * Badge and status reads for the signed-in shell. A minimum delay lets the
 * active route claim the browser connection pool before these start.
 */
export function afterShellBadgeIdle(run: () => void, timeoutMs = 1800): () => void {
  let cancelled = false;
  let idleId = 0;
  let delayId = 0;
  let idleTimer = 0;
  let stopReady = () => undefined as void;
  const go = () => {
    if (!cancelled) run();
  };
  const scheduleIdle = () => {
    if (cancelled) return;
    const ric = window.requestIdleCallback;
    if (typeof ric === "function") idleId = ric.call(window, go, { timeout: timeoutMs });
    else idleTimer = window.setTimeout(go, Math.min(timeoutMs, 240));
  };
  stopReady = whenRouteReady(() => {
    if (cancelled) return;
    delayId = window.setTimeout(scheduleIdle, 900);
  });
  return () => {
    cancelled = true;
    stopReady();
    window.clearTimeout(delayId);
    window.clearTimeout(idleTimer);
    if (idleId && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
  };
}
