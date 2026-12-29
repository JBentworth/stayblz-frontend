/**
 * Personalized 1200×630 reproduction share card for /repro/share/:token.
 * Reads GET /api/reproduction/share/:token/preview only. That lookup must
 * not increment view_count. The full report GET does count a view, so this
 * handler never calls it. Query strings cannot supply the drawn text.
 */
import { isReproShareToken } from "../../../src/share/reproOg.js";
import { parseReproPreview, reproKindLabel, type ReproPreview } from "../../../src/share/reproPreview.js";
import { REPRO_FALLBACK_CARD, renderShareCardPng, type ShareCardCopy } from "../_lib/renderShareCard.js";

export const config = {
  runtime: "edge",
};

const API = "https://api.stayblz-app.com";
const SITE = "https://stayblz-app.com";
const FALLBACK = "/images/og-repro.png";

function requestUrl(request: Request): URL {
  try {
    return new URL(request.url);
  } catch {
    return new URL(request.url, SITE);
  }
}

function tokenFrom(request: Request): string | null {
  const parts = requestUrl(request).pathname.split("/").filter(Boolean);
  if (parts.length < 4 || parts[0] !== "api" || parts[1] !== "og" || parts[2] !== "repro") return null;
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
    const preview = parseReproPreview(await response.json());
    return preview.barnName || preview.reportType ? preview : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function cardCopy(preview: ReproPreview | null): ShareCardCopy {
  if (!preview?.barnName && !preview?.reportType) return REPRO_FALLBACK_CARD;
  return {
    kicker: "Reproduction",
    hero: preview.barnName || "Stayblz barn",
    line: reproKindLabel(preview.reportType),
    action: "View update",
  };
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
  const png = await renderShareCardPng(REPRO_FALLBACK_CARD);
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
    const png = await renderShareCardPng(cardCopy(preview));
    return new Response(png, {
      status: 200,
      headers: {
        "content-type": "image/png",
        "content-length": String(png.byteLength),
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex, nofollow",
        "x-stayblz-og": preview ? "repro" : "repro-generic",
      },
    });
  } catch (error) {
    console.error("repro og card", error instanceof Error ? error.message : "failed");
    return fallback();
  }
}
