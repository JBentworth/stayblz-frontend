/** In-app notice when a newer Stayblz build is live. Detection lives in staleBuild.ts. */

type Listener = () => void;

let available = false;
let armed = false;
let pending = false;
let deployedBuild = "";
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

function dismissedKey(build: string) {
  return `stayblz.dismissedUpdate.${build || "unknown"}`;
}

function wasDismissed(build: string) {
  try {
    return sessionStorage.getItem(dismissedKey(build)) === "1";
  } catch {
    return false;
  }
}

const RELOADED_BUILD_KEY = "stayblz.reloadedUpdateBuild";

/** Remember the live build this tab already reloaded for, so the notice cannot loop. */
export function rememberReloadedUpdate(build: string) {
  try {
    sessionStorage.setItem(RELOADED_BUILD_KEY, build || "unknown");
  } catch {
    /* Reload anyway. */
  }
}

function alreadyReloadedFor(build: string) {
  try {
    const stored = sessionStorage.getItem(RELOADED_BUILD_KEY);
    if (!stored) return false;
    // A reload with no readable stamp still counts for this tab: showing the same
    // prompt again is the stuck loop iPhone users hit after tapping Reload.
    if (stored === "unknown" || !build) return true;
    return stored === build;
  } catch {
    return false;
  }
}

export const appUpdate = {
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get() {
    return available;
  },
};

/** After the first-load settle, later detections may show the notice. */
export function armAppUpdateNotice() {
  armed = true;
  if (pending) {
    pending = false;
    markAppUpdateAvailable(deployedBuild);
  }
}

/** A newer build is live. Ignored until the page has finished its first load, and after Dismiss for that build. */
export function markAppUpdateAvailable(build = "", force = false) {
  if (build) deployedBuild = build;
  if (!armed) {
    pending = true;
    return;
  }
  if (wasDismissed(deployedBuild)) return;
  if (!force && alreadyReloadedFor(deployedBuild)) return;
  if (available) return;
  available = true;
  emit();
}

/** Hide the corner notice while the outdated recovery screen is already offering Reload. */
export function hideAppUpdateNotice() {
  pending = false;
  if (!available) return;
  available = false;
  emit();
}

export function dismissAppUpdate() {
  try {
    sessionStorage.setItem(dismissedKey(deployedBuild), "1");
  } catch {
    /* Storage blocked: hiding for this visit is enough. */
  }
  pending = false;
  if (!available) return;
  available = false;
  emit();
}

/** Test-only: restore the idle state between unit checks. */
export function resetAppUpdateForTests() {
  available = false;
  armed = false;
  pending = false;
  deployedBuild = "";
}
