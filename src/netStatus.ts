// Shared, app-wide view of the connection: offline, slow requests, server unreachable.
// api.ts reports into it; ConnectionNotice shows it. No React state lives here.

export interface NetState {
  offline: boolean;
  /** Visible slow-notice weight. 0 hides the pill. */
  slow: number;
  /** "loading" when the device is online and other requests are succeeding; "connection" for genuine connectivity trouble. */
  slowTone: "loading" | "connection";
  /** The last request could not reach Stayblz or the server was down/starting. */
  unreachable: boolean;
  /** When the server stopped answering (ms), or 0. */
  downSince: number;
  /** When it answered again after being down (ms), or 0: "Back online" shows for a moment. */
  backAt: number;
}

export const SLOW_AFTER_MS = 8000;
/** Two timeouts inside this window count as a connectivity problem, not one busy widget. */
export const TIMEOUT_BURST_MS = 12_000;
/** "Back online" only after an outage people could notice, not after a one-request blip. */
const BACK_AFTER_DOWN_MS = 4000;
/** Confirm a blip with /api/health before showing "Can't reach Stayblz". */
export const HEALTH_CONFIRM_MS = 4_500;
/** "Try now" and the status page can wait a little longer than the automatic confirm probe. */
const HEALTH_CHECK_MS = 10_000;
/** How long a timeout burst keeps the pill up after the requests themselves have settled. */
const BURST_HOLD_MS = 4_000;

export const SLOW_NOTICE_COPY = {
  loading: ["Still loading…", "Taking longer than usual. Stayblz is still working on this."] as const,
  connection: ["Slow connection", "This is taking longer than usual. Check your Wi-Fi or mobile data if it continues."] as const,
};

let state: NetState = {
  offline: typeof navigator !== "undefined" && navigator.onLine === false,
  slow: 0,
  slowTone: "loading",
  unreachable: false,
  downSince: 0,
  backAt: 0,
};
const listeners = new Set<() => void>();
function set(next: Partial<NetState>) {
  state = { ...state, ...next };
  listeners.forEach((notify) => notify());
}

// While the server isn't answering, ask /api/health now and then (15 s, growing to 60 s; paused while the tab is
// hidden), so the notice can say "Back online" by itself instead of leaving people to guess.
let recheck: number | undefined;
let delay = 15_000;
/** Successful foreground answers. A confirm probe must not mark down after a later success. */
let reachEpoch = 0;
let confirmInFlight: Promise<void> | null = null;
let lastSuccessAt = 0;
let trackSeq = 0;
const slowPending = new Set<number>();
const timeoutAt: number[] = [];
let burstHold: number | undefined;

function healthUrl() {
  const env = import.meta.env;
  const base = env?.PROD ? "" : (env?.VITE_API_URL ?? "").trim().replace(/\/+$/, "");
  return `${base}/api/health`;
}
function browserOffline() {
  return (typeof navigator !== "undefined" && navigator.onLine === false) || state.offline;
}
function pruneTimeouts(now = Date.now()) {
  while (timeoutAt.length && now - timeoutAt[0]! > TIMEOUT_BURST_MS) timeoutAt.shift();
}
function recentSuccess(now = Date.now()) {
  return lastSuccessAt > 0 && now - lastSuccessAt < TIMEOUT_BURST_MS;
}
function slowToneNow(): NetState["slowTone"] {
  if (browserOffline()) return "connection";
  pruneTimeouts();
  if (timeoutAt.length >= 2) return "connection";
  if (recentSuccess() && typeof navigator !== "undefined" && navigator.onLine !== false) return "loading";
  if (typeof navigator !== "undefined" && navigator.onLine !== false) return "loading";
  return "connection";
}
function visibleSlow() {
  pruneTimeouts();
  if (slowPending.size > 0) return slowPending.size;
  if (timeoutAt.length >= 2) return timeoutAt.length;
  return 0;
}
function publishSlow() {
  const slow = visibleSlow();
  const slowTone = slowToneNow();
  if (state.slow === slow && state.slowTone === slowTone) return;
  set({ slow, slowTone });
}
function holdBurst() {
  if (typeof window === "undefined") return;
  window.clearTimeout(burstHold);
  burstHold = window.setTimeout(() => {
    pruneTimeouts();
    publishSlow();
    if (timeoutAt.length >= 2) holdBurst();
  }, BURST_HOLD_MS);
}

/** Background and long-poll calls must never raise the global slow notice. */
export function tracksSlowRequest(options?: { background?: boolean; longPoll?: boolean }) {
  return options?.background !== true && options?.longPoll !== true;
}
async function probeHealth(timeoutMs: number): Promise<boolean> {
  try {
    const stop = new AbortController();
    const timer = window.setTimeout(() => stop.abort(), timeoutMs);
    const res = await fetch(healthUrl(), { cache: "no-store", credentials: "omit", signal: stop.signal }).finally(() =>
      window.clearTimeout(timer),
    );
    const data = res.ok ? await res.json().catch(() => null) : null;
    return data?.ok === true;
  } catch {
    return false;
  }
}
async function checkNow(): Promise<boolean> {
  if (await probeHealth(HEALTH_CHECK_MS)) {
    netStatus.reachable();
    return true;
  }
  return false;
}
function schedule() {
  window.clearTimeout(recheck);
  if (!state.unreachable) return;
  recheck = window.setTimeout(async () => {
    if (document.visibilityState === "hidden" || state.offline) return schedule();
    if (!(await checkNow())) {
      delay = Math.min(60_000, Math.round(delay * 1.5));
      schedule();
    }
  }, delay);
}

export const netStatus = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /** Call when a primary/blocking request starts; call the returned function when it settles. */
  track(): () => void {
    const id = ++trackSeq;
    let done = false;
    let marked = false;
    const timer = window.setTimeout(() => {
      if (done) return;
      marked = true;
      slowPending.add(id);
      publishSlow();
    }, SLOW_AFTER_MS);
    return () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      if (marked) slowPending.delete(id);
      publishSlow();
    };
  },
  /** A request hit its own time limit. Two timeouts close together raise the connectivity pill. */
  noteTimeout: () => {
    timeoutAt.push(Date.now());
    pruneTimeouts();
    holdBurst();
    publishSlow();
  },
  reachable: () => {
    reachEpoch += 1;
    lastSuccessAt = Date.now();
    timeoutAt.length = 0;
    if (typeof window !== "undefined") window.clearTimeout(burstHold);
    publishSlow();
    if (!state.unreachable) return;
    window.clearTimeout(recheck);
    delay = 15_000;
    const noticed = Date.now() - state.downSince >= BACK_AFTER_DOWN_MS;
    set({ unreachable: false, downSince: 0, backAt: noticed ? Date.now() : 0 });
  },
  unreachable: () => {
    if (state.unreachable) return;
    set({ unreachable: true, downSince: Date.now(), backAt: 0 });
    schedule();
  },
  /**
   * A foreground request failed with a network error or 502/503/504. Ask /api/health before treating Stayblz as
   * unreachable: one slow or failed widget is not a down server. Concurrent failures share one probe.
   */
  confirmDown: () => {
    if (browserOffline()) {
      netStatus.unreachable();
      return;
    }
    if (state.unreachable || confirmInFlight) return;
    const epoch = reachEpoch;
    confirmInFlight = (async () => {
      const ok = await probeHealth(HEALTH_CONFIRM_MS);
      if (ok || reachEpoch !== epoch) return;
      netStatus.unreachable();
    })().finally(() => {
      confirmInFlight = null;
    });
  },
  /** "Try now" on the notice and the status page. Resolves true when the server answered. */
  checkNow,
  /** The "Back online" moment is over. */
  clearBack: () => state.backAt && set({ backAt: 0 }),
};

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    set({ offline: false });
    publishSlow();
    if (state.unreachable) void checkNow();
  });
  window.addEventListener("offline", () => {
    set({ offline: true });
    publishSlow();
  });
}
