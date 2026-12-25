import { API_BASE } from "../api";

/**
 * Mock data is the default. Set VITE_CHALLENGE_API=live to call the real
 * GET /api/challenge/* endpoints from stayblz-backend PR #300.
 * VITE_CHALLENGE_API_BASE optionally points those calls at another host.
 */
export function challengeUsesMock(): boolean {
  const raw = String(import.meta.env.VITE_CHALLENGE_API ?? "mock").trim().toLowerCase();
  return raw !== "live";
}

export function challengeApiBase(): string {
  const override = String(import.meta.env.VITE_CHALLENGE_API_BASE ?? "").trim().replace(/\/+$/, "");
  return override || API_BASE;
}

export function challengeApiUrl(path: string): string {
  const base = challengeApiBase();
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Same-origin CDN files served from `public/media`. */
export const CHALLENGE_EXPLAINER_VIDEO_PATH = "/media/stayblz-racing-challenge-explainer.mp4";
export const CHALLENGE_EXPLAINER_POSTER_PATH = "/media/stayblz-racing-challenge-poster.jpg";

function hostedMediaUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
  } catch {
    return null;
  }
  return null;
}

/**
 * Default is the Vercel-hosted explainer. Set VITE_CHALLENGE_EXPLAINER_VIDEO_URL
 * to a same-origin path or http(s) URL to point the player at another file later.
 * Production CSP currently allows media-src 'self' blob:, so an external host
 * also needs a matching media-src entry.
 */
export function challengeExplainerVideoUrl(): string {
  return hostedMediaUrl(String(import.meta.env.VITE_CHALLENGE_EXPLAINER_VIDEO_URL ?? "")) ?? CHALLENGE_EXPLAINER_VIDEO_PATH;
}

export function challengeExplainerPosterUrl(): string {
  return CHALLENGE_EXPLAINER_POSTER_PATH;
}
