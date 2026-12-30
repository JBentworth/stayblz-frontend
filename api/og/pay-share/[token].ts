/**
 * Open Graph HTML for a pay link. Used when a crawler rewrite lands here
 * instead of middleware. Same tags as middleware: personalized card, pay-link
 * og:url, noindex. Preview lookup does not mark the invoice viewed.
 */
import { isPayToken, payShareHtml } from "../../../src/share/payOg.js";
import { parsePayPreview, type PayPreview } from "../../../src/share/payPreview.js";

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
  if (parts.length < 4 || parts[0] !== "api" || parts[1] !== "og" || parts[2] !== "pay-share") return null;
  let token = "";
  try {
    token = decodeURIComponent(parts[3] ?? "");
  } catch {
    return null;
  }
  return isPayToken(token) ? token : null;
}

async function loadSmsSelfServe(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${API}/api/features`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { smsSelfServeNumbers?: unknown };
    return body?.smsSelfServeNumbers === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function loadPreview(token: string): Promise<PayPreview | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${API}/api/pay/${encodeURIComponent(token)}/preview`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return null;
    return parsePayPreview(await response.json());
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
  try {
    const token = tokenFrom(request);
    if (!token) return htmlResponse(payShareHtml("", null), false);
    const [preview, selfServe] = await Promise.all([loadPreview(token), loadSmsSelfServe()]);
    return htmlResponse(payShareHtml(token, preview, selfServe), !!preview?.barnName);
  } catch {
    return htmlResponse(payShareHtml("", null), false);
  }
}
