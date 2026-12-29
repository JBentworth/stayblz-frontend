/**
 * Social apps read the first HTML for /p/:id, /h/:id, workout clips, pay
 * links, and reproduction share links, and do not run the app. This replaces
 * the preview tags in index.html and leaves every other route, and the inline
 * theme script, alone. The service worker does not cache these responses as
 * the offline shell (public/sw.js).
 */
import { buildShareMeta, injectShareMeta, parsePublicPost, withFramedImage } from "./src/share/ogDocument.js";
import { POST_ID } from "./src/share/links.js";
import { parseWorkout, workoutPreviewMeta } from "./src/tv/workoutShare.js";
import {
  HORSE_OG_ID,
  buildHorseShareMeta,
  isLinkPreviewCrawler,
  mergeHorseOg,
  parseHorseShareForOg,
  previewHorseFromShareId,
} from "./src/share/horseOg.js";
import { buildPayShareMeta, injectPayShareMeta, isPayToken } from "./src/share/payOg.js";
import { parsePayPreview, type PayPreview } from "./src/share/payPreview.js";
import { buildReproShareMeta, injectReproShareMeta, isReproShareToken } from "./src/share/reproOg.js";
import { parseReproPreview, type ReproPreview } from "./src/share/reproPreview.js";

export const config = {
  matcher: [
    "/p/:id",
    "/p/:id/",
    "/h/:id",
    "/h/:id/",
    "/tv/workouts/:id",
    "/tv/workouts/:id/",
    "/pay/:token",
    "/pay/:token/",
    "/repro/share/:token",
    "/repro/share/:token/",
  ],
};

const API = "https://api.stayblz-app.com";

async function loadShell(request: Request): Promise<string | null> {
  try {
    const url = new URL("/index.html", request.url);
    const response = await fetch(url, { headers: { "x-stayblz-shell": "1" } });
    if (!response.ok) return null;
    const html = await response.text();
    if (!html.includes("</head>")) return null;
    return html;
  } catch {
    return null;
  }
}

async function loadPost(id: string): Promise<ReturnType<typeof parsePublicPost>> {
  if (!POST_ID.test(id)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${API}/api/public/posts/${encodeURIComponent(id)}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return parsePublicPost(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function htmlResponse(html: string, hit: boolean): Response {
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": hit ? "public, max-age=60" : "no-cache",
      "x-stayblz-share-meta": hit ? "hit" : "miss",
    },
  });
}

async function loadWorkout(id: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${API}/api/tv/workouts/${encodeURIComponent(id)}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    const body = await response.json() as { workout?: unknown };
    return parseWorkout(body.workout);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadPayPreview(token: string): Promise<PayPreview | null> {
  if (!isPayToken(token)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${API}/api/pay/${encodeURIComponent(token)}/preview`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    const preview = parsePayPreview(await response.json());
    return preview.barnName ? preview : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function payHtmlResponse(html: string, hit: boolean): Response {
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-stayblz-share-meta": hit ? "hit" : "miss",
    },
  });
}

async function loadReproPreview(token: string): Promise<ReproPreview | null> {
  if (!isReproShareToken(token)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    // Preview only. GET /api/reproduction/share/:token increments view_count.
    const response = await fetch(`${API}/api/reproduction/share/${encodeURIComponent(token)}/preview`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    const preview = parseReproPreview(await response.json());
    return preview.barnName || preview.reportType ? preview : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadHorseShare(id: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${API}/api/public/horses/${encodeURIComponent(id)}/share`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (response.ok) return await response.json();
    const local = previewHorseFromShareId(id);
    if (!local?.code || !local.name) return null;
    const params = new URLSearchParams({ code: local.code, name: local.name });
    const racing = await fetch(`${API}/api/public/racing-horses/share?${params.toString()}`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!racing.ok) return null;
    return await racing.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function horsePreviewResponse(request: Request, id: string): Promise<Response> {
  const shell = await loadShell(request);
  if (!shell) return new Response("Stayblz", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  const local = previewHorseFromShareId(id);
  // People get the app shell immediately. ff_/mn_ ids already carry the horse name
  // for the first paint; crawlers still wait (up to 2.5s) so shared links keep a card.
  const crawler = isLinkPreviewCrawler(request.headers.get("user-agent") ?? "");
  const remote = crawler && HORSE_OG_ID.test(id) ? parseHorseShareForOg(id, await loadHorseShare(id)) : null;
  const horse = mergeHorseOg(local, remote);
  const meta = buildHorseShareMeta(horse, id);
  return htmlResponse(injectShareMeta(shell, meta), !!horse?.name);
}

export default async function middleware(request: Request): Promise<Response> {
  // The shell fetch must not be rewritten into another preview page.
  if (request.headers.get("x-stayblz-shell") === "1") {
    return fetch(new URL("/index.html", request.url));
  }
  const url = new URL(request.url);
  if (url.pathname.startsWith("/repro/share/")) {
    let token = "";
    try {
      token = decodeURIComponent(url.pathname.replace(/\/+$/, "").split("/")[3] ?? "");
    } catch {
      token = url.pathname.replace(/\/+$/, "").split("/")[3] ?? "";
    }
    try {
      const shell = await loadShell(request);
      if (!shell) {
        return new Response("Stayblz", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, nofollow" },
        });
      }
      const preview = await loadReproPreview(token);
      const meta = buildReproShareMeta(token, preview);
      return payHtmlResponse(injectReproShareMeta(shell, meta), !!(preview?.barnName || preview?.reportType));
    } catch {
      const shell = await loadShell(request);
      if (shell) return payHtmlResponse(injectReproShareMeta(shell, buildReproShareMeta(token, null)), false);
      return new Response("Stayblz", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, nofollow" },
      });
    }
  }
  if (url.pathname.startsWith("/pay/")) {
    let token = "";
    try {
      token = decodeURIComponent(url.pathname.replace(/\/+$/, "").split("/")[2] ?? "");
    } catch {
      token = url.pathname.replace(/\/+$/, "").split("/")[2] ?? "";
    }
    try {
      const shell = await loadShell(request);
      if (!shell) return new Response("Stayblz", { status: 200, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, nofollow" } });
      const preview = await loadPayPreview(token);
      const meta = buildPayShareMeta(token, preview);
      return payHtmlResponse(injectPayShareMeta(shell, meta), !!preview?.barnName);
    } catch {
      const shell = await loadShell(request);
      if (shell) return payHtmlResponse(injectPayShareMeta(shell, buildPayShareMeta(token, null)), false);
      return new Response("Stayblz", { status: 200, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, nofollow" } });
    }
  }
  if (url.pathname.startsWith("/h/")) {
    let horseId = "";
    try {
      horseId = decodeURIComponent(url.pathname.replace(/\/+$/, "").split("/")[2] ?? "");
    } catch {
      horseId = url.pathname.replace(/\/+$/, "").split("/")[2] ?? "";
    }
    try {
      return await horsePreviewResponse(request, horseId);
    } catch {
      const shell = await loadShell(request);
      if (shell) return htmlResponse(shell, false);
      return new Response("Stayblz", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    }
  }
  if (url.pathname.startsWith("/tv/workouts/")) {
    const workoutId = decodeURIComponent(url.pathname.replace(/\/+$/, "").split("/")[3] ?? "");
    try {
      const shell = await loadShell(request);
      if (!shell) return new Response("Stayblz", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
      const workout = await loadWorkout(workoutId);
      const meta = workoutPreviewMeta(workout, `https://stayblz-app.com/tv/workouts/${encodeURIComponent(workoutId)}`);
      return htmlResponse(injectShareMeta(shell, meta), !!workout);
    } catch {
      const shell = await loadShell(request);
      if (shell) return htmlResponse(shell, false);
      return new Response("Stayblz", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    }
  }
  const id = decodeURIComponent(url.pathname.replace(/\/+$/, "").split("/")[2] ?? "");
  try {
    const shell = await loadShell(request);
    if (!shell) return new Response("Stayblz", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    const post = await loadPost(id);
    const meta = withFramedImage(
      buildShareMeta(post, `https://stayblz-app.com/p/${encodeURIComponent(id)}`),
      post,
      new URL(request.url).origin,
    );
    return htmlResponse(injectShareMeta(shell, meta), !!post);
  } catch {
    const shell = await loadShell(request);
    if (shell) return htmlResponse(shell, false);
    return new Response("Stayblz", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }
}
