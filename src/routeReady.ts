/**
 * Hold non-critical shell reads until the current route has started its own data.
 * Other pages leave this ready, so badges and idle work keep their usual timing.
 */
let held = typeof window !== "undefined" && window.location.pathname.startsWith("/claim-game");
const waiters = new Set<() => void>();

function flush() {
  if (held) return;
  const pending = [...waiters];
  waiters.clear();
  pending.forEach((run) => run());
}

/** Call when a route begins a blocking first load. Pair with `markRouteReady`. */
export function holdRouteReady() {
  held = true;
}

/** Call when that route's first data has settled, or the page is leaving. */
export function markRouteReady() {
  held = false;
  flush();
}

export function routeReadyNow() {
  return !held;
}

function readyTimeout(timeoutMs: number) {
  // Claim Game keeps shell reads held until picks paint. The usual 4s timeout
  // was starting badges and workspaces while the page chunk was still opening.
  if (held && typeof window !== "undefined" && window.location.pathname.startsWith("/claim-game")) {
    return Math.max(timeoutMs, 20_000);
  }
  return timeoutMs;
}

/** Run after the current route is ready, or when `timeoutMs` passes. */
export function whenRouteReady(run: () => void, timeoutMs = 4_000): () => void {
  if (!held) {
    run();
    return () => undefined;
  }
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    waiters.delete(go);
    window.clearTimeout(timer);
    run();
  };
  waiters.add(go);
  const timer = window.setTimeout(go, readyTimeout(timeoutMs));
  return () => {
    done = true;
    waiters.delete(go);
    window.clearTimeout(timer);
  };
}

export function whenRouteReadyPromise(timeoutMs = 4_000): Promise<void> {
  if (!held) return Promise.resolve();
  return new Promise((resolve) => {
    whenRouteReady(() => resolve(), timeoutMs);
  });
}
