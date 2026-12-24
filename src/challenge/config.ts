import { API_BASE } from "../api";

/**
 * Mock data is the default until the Stayblz backend challenge routes land.
 * Set VITE_CHALLENGE_API=live to call the real GET /api/challenge/* endpoints.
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
