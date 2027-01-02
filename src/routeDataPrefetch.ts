/**
 * Start a route's first API reads as soon as the member aims at its link, or as
 * soon as the address changes, so the page does not wait on the chunk to mount.
 */
import { api } from "./api";
import { cachedUserSnapshot } from "./sessionHint";
import { lastKnownFeatures, loadFeatures } from "./features/flags";
import { todayISO } from "./components/racing/format";
import {
  STAYBLZ_DATA_MEETINGS_TIMEOUT_MS,
  STAYBLZ_DATA_STATUS_TIMEOUT_MS,
  buildDefaultMeetingsPrefetchPath,
} from "./components/stayblz-data/stayblzDataLoad";

const started = new Map<string, number>();
const PREFETCH_TTL_MS = 4_000;

function once(key: string, run: () => void) {
  const now = Date.now();
  const last = started.get(key) ?? 0;
  if (now - last < PREFETCH_TTL_MS) return;
  started.set(key, now);
  run();
}

function cachedStableHeaders(): Record<string, string> | null {
  const userId = cachedUserSnapshot()?.id;
  if (!userId) return null;
  try {
    const saved = localStorage.getItem(`stayblz.stable.${userId}`) ?? "";
    const raw = sessionStorage.getItem(`stayblz.stables.${userId}`) ?? localStorage.getItem(`stayblz.stables.${userId}`);
    const stables = raw ? (JSON.parse(raw) as Array<{ id?: string }>) : [];
    const id = stables.some((row) => row?.id === saved) ? saved : stables[0]?.id;
    return id ? { "X-Stayblz-Stable": id } : null;
  } catch {
    return null;
  }
}

function storedBreed(): "quarter_horse" | "thoroughbred" {
  try {
    const stored = localStorage.getItem("stayblz.nominations.breed");
    if (stored === "thoroughbred" || stored === "quarter_horse") return stored;
  } catch {
    /* Default breed is enough to start the shop list. */
  }
  return "quarter_horse";
}

function marketplaceListingsPath(search: string): string | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get("tab") === "followed") return null;
  const query = new URLSearchParams();
  for (const key of ["breed", "discipline", "type", "gender", "color", "priceMin", "priceMax", "ageMin", "ageMax", "heightMin", "heightMax", "location", "sort", "mine"]) {
    const value = (params.get(key) ?? "").trim();
    if (value) query.set(key, value);
  }
  const suffix = query.toString();
  return `/api/marketplace/listings${suffix ? `?${suffix}` : ""}`;
}

/** Warm the reads a destination page will make on its first paint. */
export function prefetchRouteData(href: string) {
  let path = href;
  let search = "";
  try {
    const url = new URL(href, typeof window === "undefined" ? "http://stayblz.local" : window.location.origin);
    path = url.pathname;
    search = url.search;
  } catch {
    const cut = href.indexOf("?");
    path = cut >= 0 ? href.slice(0, cut) : href;
    search = cut >= 0 ? href.slice(cut) : "";
  }

  if (path === "/dashboard" || path === "/") {
    once("dashboard", () => {
      void loadFeatures().catch(() => undefined);
      void api.get("/api/dashboard/growth").catch(() => undefined);
      void api.get("/api/claim-game/status", { priority: "high" }).catch(() => undefined);
      void api.get("/api/claim-game/picks?limit=20", { priority: "high" }).catch(() => undefined);
      const userId = cachedUserSnapshot()?.id;
      if (userId) void api.get(`/api/avatars/lookup?ids=${encodeURIComponent(userId)}`).catch(() => undefined);
    });
    return;
  }

  if (path === "/workspace/billing" || path.startsWith("/workspace/billing/")) {
    const headers = cachedStableHeaders();
    if (!headers) return;
    once(`workspace-billing:${headers["X-Stayblz-Stable"]}`, () => {
      void api.get("/api/workspace/billing/overview", { headers }).catch(() => undefined);
      void api.get("/api/workspace/billing/payments", { headers }).catch(() => undefined);
    });
    return;
  }

  if (path === "/billing" || path.startsWith("/billing/")) {
    once("billing", () => {
      void api.get("/api/billing/overview").catch(() => undefined);
      void api.get("/api/billing/consents").catch(() => undefined);
    });
    return;
  }

  if (path === "/marketplace") {
    const listings = marketplaceListingsPath(search);
    if (!listings) return;
    once(`marketplace:${listings}`, () => {
      void api.get(listings).catch(() => undefined);
      const suffix = listings.includes("?") ? listings.slice(listings.indexOf("?")) : "";
      void api.get(`/api/public/marketplace${suffix}`).catch(() => undefined);
    });
    return;
  }

  if (path === "/stallions" || path.startsWith("/stallions/")) {
    once("stallions", () => {
      void api.get("/api/public/stallions").catch(() => undefined);
    });
    return;
  }

  if (path === "/auction/catalog/built" || path === "/sale-catalogs") {
    once("catalog-recent", () => {
      void api.get("/api/catalog/recent", { background: true }).catch(() => undefined);
    });
    return;
  }

  if (path === "/account/horses" || path === "/my-horses") {
    once("horses", () => {
      void api.get("/api/community/me").catch(() => undefined);
      const id = cachedUserSnapshot()?.id;
      if (id) void api.get(`/api/community/people/${id}/horses`).catch(() => undefined);
      void api.get("/api/community/horse-invites").catch(() => undefined);
    });
    return;
  }

  if (path === "/stables") {
    const headers = cachedStableHeaders();
    if (!headers) return;
    once(`stables:${headers["X-Stayblz-Stable"]}`, () => {
      void api.get("/api/workspaces/members", { headers }).catch(() => undefined);
      void api.get("/api/workspaces/invitations", { headers }).catch(() => undefined);
    });
    return;
  }

  if (path === "/claim-game" || path.startsWith("/claim-game")) {
    once(`claim-game:${search}`, () => {
      void api.get("/api/claim-game/status", { priority: "high" }).catch(() => undefined);
      const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
      const window = params.get("window") || "today";
      void api.get(`/api/claim-game/picks?limit=20&window=${encodeURIComponent(window)}`, { priority: "high" }).catch(() => undefined);
      if (params.get("tab") === "entries") {
        void api.get("/api/claim-game/board?days=14&limit=15&offset=0&sort=hottest", { priority: "high" }).catch(() => undefined);
      }
    });
    return;
  }

  if (path === "/stayblz-data" || path.startsWith("/stayblz-data/")) {
    if (!cachedUserSnapshot()) return;
    const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    const tab = params.get("tab");
    const isDefaultMeetings = (!tab || tab === "meeting" || tab === "races" || tab === "formfav") && params.get("ff") !== "stats" && params.get("view") !== "results";
    if (!isDefaultMeetings) return;
    if (params.get("from") || params.get("to") || params.get("codes") || params.get("tz") || params.get("country")) return;
    const startMeetings = (entriesAhead: boolean) => {
      const meetingsPath = buildDefaultMeetingsPrefetchPath(todayISO(), entriesAhead);
      once(`stayblz-data:${meetingsPath}`, () => {
        void api.get("/api/stayblz-data/formfav/status", { timeoutMs: STAYBLZ_DATA_STATUS_TIMEOUT_MS, background: true }).catch(() => undefined);
        void api.get(meetingsPath, { timeoutMs: STAYBLZ_DATA_MEETINGS_TIMEOUT_MS, background: true }).catch(() => undefined);
      });
    };
    const known = lastKnownFeatures();
    if (known) startMeetings(Boolean(known.entriesAhead));
    else {
      void loadFeatures()
        .then((flags) => startMeetings(Boolean(flags.entriesAhead)))
        .catch(() => startMeetings(false));
    }
    return;
  }

  if (path === "/nominations") {
    const breed = storedBreed();
    once(`nominations:${breed}`, () => {
      void api.get(`/api/nominations/races?breed=${breed}&limit=100&offset=0`).catch(() => undefined);
      void api.get(`/api/nominations/filters?breed=${breed}`).catch(() => undefined);
    });
  }
}
