/**
 * Open Graph HTML for a pay link. Used when a crawler rewrite lands here
 * instead of middleware. Same tags as middleware: personalized card, pay-link
 * og:url, noindex. Preview lookup does not mark the invoice viewed.
 */
import { isPayToken, payShareHtml } from "../../../src/share/payOg.js";
import { loadPayPreview } from "../../../src/share/payPreviewFetch.js";

export const config = {
  runtime: "edge",
};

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
  if (parts.length < 4 || parts[0] !== "api" || parts[1] !== "og" || parts[2] !== "pay-share") return null;
  let token = "";
  try {
    token = decodeURIComponent(parts[3] ?? "");
  } catch {
    return null;
  }
  return isPayToken(token) ? token : null;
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
  if (!token) return htmlResponse(payShareHtml("", null), false);
  const preview = await loadPayPreview(token);
  return htmlResponse(payShareHtml(token, preview), !!preview?.barnName);
}
