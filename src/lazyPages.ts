import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import {
  beginActiveLazyLoad,
  endActiveLazyLoad,
  isStaleBuildError,
  noteBackgroundStaleChunk,
} from "./staleBuild";

/**
 * Each page is its own small download, so the first screen doesn't wait for every page of Stayblz.
 * To keep moving between pages instant, the other pages are fetched quietly a moment after the first
 * screen is up (and saved by the service worker for the next visit).
 */
type Loader = () => Promise<unknown>;
const loaders: Loader[] = [];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type LazyPage<T extends ComponentType<any>> = LazyExoticComponent<T> & {
  /** Start downloading this page now (when we already know it's coming). */
  preload: () => void;
};

function noteIfStale(error: unknown) {
  if (isStaleBuildError(error)) noteBackgroundStaleChunk();
}

function pause(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** A page module must export the component. An empty or half-written file is a failed download. */
export function pageModule<T>(mod: { default?: T } | null | undefined): { default: T } {
  if (!mod || mod.default == null) {
    throw new Error("Failed to fetch dynamically imported module: page export missing");
  }
  return { default: mod.default };
}

/**
 * First loads can lose a page file for a moment (a release, a dropped request).
 * Try the download again before the error boundary treats the page as crashed.
 */
export async function loadPageModule<T>(load: () => Promise<{ default?: T } | null | undefined>, attempts = 3): Promise<{ default: T }> {
  let last: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return pageModule(await load());
    } catch (error) {
      last = error;
      if (attempt === attempts - 1) break;
      if (typeof navigator !== "undefined" && navigator.onLine === false) break;
      await pause(160 * (attempt + 1));
    }
  }
  throw last;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function page<T extends ComponentType<any>>(load: () => Promise<{ default: T }>): LazyPage<T> {
  // One download per page however many times it is asked for; a failed one may be tried again.
  let pending: Promise<{ default: T }> | null = null;
  const once = () =>
    (pending ??= loadPageModule(load).catch((error) => {
      pending = null;
      throw error;
    }));
  loaders.push(once);
  const component = lazy(() => {
    beginActiveLazyLoad();
    return once().finally(() => {
      endActiveLazyLoad();
    });
  });
  return Object.assign(component, {
    preload: () =>
      void once().catch((error) => {
        noteIfStale(error);
      }),
  });
}

let started = false;
let pauseUntil = 0;

/** Hold background page downloads while a click is turning into a route change. */
export function noteNavigationIntent(holdMs = 1200) {
  pauseUntil = Math.max(pauseUntil, Date.now() + holdMs);
}

function backgroundPreloadPaused() {
  return Date.now() < pauseUntil;
}

/** Fetch the remaining pages one at a time while the device is idle. Skipped on data-saver and very slow connections. */
export function preloadPages(delayMs = 2500) {
  if (started || typeof window === "undefined") return;
  started = true;
  // The development server sends every page as hundreds of separate files; fetching them all in the background
  // would only slow down the page being worked on (and the tests). The built site sends one small file per page.
  if (import.meta.env.DEV) return;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? "")) return;
  const idle: (run: () => void) => void =
    "requestIdleCallback" in window ? (run) => window.requestIdleCallback(run, { timeout: 4000 }) : (run) => window.setTimeout(run, 200);
  let next = 0;
  const step = () => {
    if (next >= loaders.length) return;
    if (document.visibilityState === "hidden") {
      // Nobody is looking: carry on when they are.
      document.addEventListener("visibilitychange", () => idle(step), { once: true });
      return;
    }
    if (backgroundPreloadPaused()) {
      window.setTimeout(() => idle(step), 160);
      return;
    }
    void loaders[next++]()
      .catch((error) => {
        if (!isStaleBuildError(error)) return;
        noteBackgroundStaleChunk();
        next = loaders.length;
      })
      .then(() => window.setTimeout(() => idle(step), 120));
  };
  window.setTimeout(() => idle(step), delayMs);
}
