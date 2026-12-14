/**
 * Social apps read the first HTML for /p/:id and do not run the app.
 * This replaces the preview tags in index.html and leaves every other route,
 * and the inline theme script, alone. The service worker does not cache this
 * response as the offline shell (public/sw.js).
 */
import { buildShareMeta, injectShareMeta, parsePublicPost, withFramedImage } from "./src/share/ogDocument.js";
import { POST_ID } from "./src/share/links.js";
import { parseWorkout, workoutPreviewMeta } from "./src/tv/workoutShare.js";

export const config = {
  matcher: ["/p/:id", "/p/:id/", "/tv/workouts/:id", "/tv/workouts/:id/"],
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

export default async function middleware(request: Request): Promise<Response> {
  // The shell fetch must not be rewritten into another preview page.
  if (request.headers.get("x-stayblz-shell") === "1") {
    return fetch(new URL("/index.html", request.url));
  }
  const url = new URL(request.url);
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
