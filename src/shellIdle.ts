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
