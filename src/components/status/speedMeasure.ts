import { API_BASE } from "../../api";

/**
 * The speed check on /status: is a slow Stayblz this device's internet, or Stayblz itself?
 *
 * Three things are timed from this browser, all against Stayblz's own addresses (the site's security policy lets
 * the page talk to nothing else):
 *  - the website (a tiny file from the network that serves Stayblz's pages, close to the visitor): mostly the
 *    visitor's own connection;
 *  - a download of a file of known size: the connection's real speed;
 *  - the Stayblz server (the API): the website's time plus the server's own.
 * The service worker leaves /speed/ alone (public/sw.js), so nothing here is answered from a saved copy.
 */
import type { Measured } from "./speedRules";

export * from "./speedRules";

export const SAMPLE_BYTES = 512 * 1024;
const PING_TIMEOUT_MS = 8000;
const DOWNLOAD_TIMEOUT_MS = 9000;

async function timed(url: string): Promise<number | null> {
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), PING_TIMEOUT_MS);
  const started = performance.now();
  try {
    const response = await fetch(url, { cache: "no-store", credentials: "omit", signal: stop.signal });
    await response.arrayBuffer();
    return response.ok ? Math.round(performance.now() - started) : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** One warm-up (it may open the connection), then the middle of three. */
async function ping(url: () => string): Promise<number | null> {
  if ((await timed(url())) === null) return null;
  const times: number[] = [];
  for (let i = 0; i < 3; i++) {
    const ms = await timed(url());
    if (ms !== null) times.push(ms);
  }
  times.sort((a, b) => a - b);
  return times.length ? times[Math.floor((times.length - 1) / 2)] : null;
}

/** Megabits per second over a file of random bytes (it can't be squeezed smaller on the way). */
async function download(): Promise<number | null> {
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), DOWNLOAD_TIMEOUT_MS);
  let bytes = 0;
  let started = 0;
  try {
    const response = await fetch(`/speed/sample.bin?t=${Date.now()}`, { cache: "no-store", credentials: "omit", signal: stop.signal });
    if (!response.ok || !response.body) return null;
    // The clock starts when the answer begins, so the wait before it isn't counted as slow download.
    started = performance.now();
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
    }
  } catch {
    /* Stopped at the time limit: what arrived so far still tells the speed. */
  } finally {
    window.clearTimeout(timer);
  }
  if (!started || bytes < 50_000) return null;
  // A very fast line can deliver the whole file within a millisecond or two: count at least 5 ms, so the
  // answer tops out near 800 Mbps instead of a meaningless huge number (the page shows that as "over 100").
  const seconds = Math.max(0.005, (performance.now() - started) / 1000);
  return Math.round(((bytes * 8) / seconds / 1e6) * 10) / 10;
}

export async function measure(onStep?: (step: "site" | "download" | "server") => void): Promise<Measured> {
  onStep?.("site");
  const siteMs = await ping(() => `/speed/ping.txt?t=${Date.now()}${Math.random().toString(36).slice(2, 6)}`);
  onStep?.("server");
  const apiMs = await ping(() => `${API_BASE}/api/health`);
  onStep?.("download");
  const downMbps = siteMs === null ? null : await download();
  return { siteMs, apiMs, downMbps };
}

/** How this visit loaded, from the browser's own record. */
export function visitTimings(): { firstByteMs: number; readyMs: number } | null {
  const entry = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (!entry || !entry.domContentLoadedEventEnd) return null;
  return { firstByteMs: Math.round(entry.responseStart), readyMs: Math.round(entry.domContentLoadedEventEnd) };
}

/** What the browser itself says about the connection (Chrome, Edge and Android only). */
export function connectionHint(): string | null {
  const c = (navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number; saveData?: boolean } }).connection;
  if (!c?.effectiveType) return null;
  const kind = { "slow-2g": "a very slow connection", "2g": "a slow (2G-like) connection", "3g": "a medium (3G-like) connection", "4g": "a fast connection" }[c.effectiveType];
  if (!kind) return null;
  return `Your browser reports ${kind}${c.saveData ? ", with data saver on" : ""}.`;
}
