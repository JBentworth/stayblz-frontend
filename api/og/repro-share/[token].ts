/**
 * Open Graph HTML for a reproduction share link. Used when a crawler rewrite
 * lands here instead of middleware. Same tags as middleware: barn and kind of
 * update only, share-link og:url, noindex. Preview lookup does not count a view.
 */
import { isReproShareToken, reproShareHtml } from "../../../src/share/reproOg.js";
import { parseReproPreview, type ReproPreview } from "../../../src/share/reproPreview.js";

export const config = {
  runtime: "edge",
};

const API = "https://api.stayblz-app.com";
const SITE = "https://stayblz-app.com";

function requestUrl(request: Request): URL {
  try {
    return new URL(request.url);
  } catch {
    return new URL(request.url, SITE);
  }
}

function tokenFrom(request: Request): string | null {
  const parts = requestUrl(request).pathname.split("/").filter(Boolean);
  if (parts.length < 4 || parts[0] !== "api" || parts[1] !== "og" || parts[2] !== "repro-share") return null;
  let token = "";
  try {
    token = decodeURIComponent(parts[3] ?? "");
  } catch {
    return null;
  }
  return isReproShareToken(token) ? token : null;
}

async function loadPreview(token: string): Promise<ReproPreview | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${API}/api/reproduction/share/${encodeURIComponent(token)}/preview`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return parseReproPreview(await response.json());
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
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-stayblz-share-meta": hit ? "hit" : "miss",
    },
  });
}

export default async function handler(request: Request): Promise<Response> {
  const token = tokenFrom(request);
  if (!token) return htmlResponse(reproShareHtml("", null), false);
  const preview = await loadPreview(token);
  return htmlResponse(reproShareHtml(token, preview), !!(preview?.barnName || preview?.reportType));
}
