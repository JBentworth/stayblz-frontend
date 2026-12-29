/**
 * Personalized 1200×630 invoice card for /pay/:token.
 * Reads GET /api/pay/:token/preview only. That lookup does not mark the
 * invoice viewed. Query strings cannot supply the drawn text.
 */
import { isPayToken } from "../../../src/share/payOg.js";
import { parsePayPreview, type PayPreview } from "../../../src/share/payPreview.js";
import { renderPayCardPng } from "../_lib/renderPayCard.js";

export const config = {
  runtime: "edge",
};

const API = "https://api.stayblz-app.com";
const SITE = "https://stayblz-app.com";
const FALLBACK = "/images/og-pay.png";

function requestUrl(request: Request): URL {
  try {
    return new URL(request.url);
  } catch {
    return new URL(request.url, SITE);
  }
}

function tokenFrom(request: Request): string | null {
  const parts = requestUrl(request).pathname.split("/").filter(Boolean);
  if (parts.length < 4 || parts[0] !== "api" || parts[1] !== "og" || parts[2] !== "pay") return null;
  let token = "";
  try {
    token = decodeURIComponent(parts[3] ?? "");
  } catch {
    return null;
  }
  return isPayToken(token) ? token : null;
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

async function fallback(): Promise<Response> {
  try {
    const file = await fetch(`${SITE}${FALLBACK}`);
    if (file.ok) {
      return new Response(file.body, {
        status: 200,
        headers: {
          "content-type": "image/png",
          "cache-control": "public, max-age=120",
          "x-robots-tag": "noindex, nofollow",
          "x-stayblz-og": "fallback",
        },
      });
    }
  } catch {
    /* Draw a blank branded card if the static file is missing. */
  }
  const png = await renderPayCardPng(null);
  return new Response(png, {
    status: 200,
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=120",
      "x-robots-tag": "noindex, nofollow",
      "x-stayblz-og": "fallback",
    },
  });
}

export default async function handler(request: Request): Promise<Response> {
  const token = tokenFrom(request);
  if (!token) return fallback();
  try {
    const preview = await loadPreview(token);
    if (!preview?.barnName) return fallback();
    const png = await renderPayCardPng(preview);
    return new Response(png, {
      status: 200,
      headers: {
        "content-type": "image/png",
        "content-length": String(png.byteLength),
        "cache-control": "public, max-age=60, s-maxage=60",
        "cdn-cache-control": "public, s-maxage=60",
        "x-robots-tag": "noindex, nofollow",
        "x-stayblz-og": "pay",
      },
    });
  } catch (error) {
    console.error("pay og card", error instanceof Error ? error.message : "failed");
    return fallback();
  }
}
