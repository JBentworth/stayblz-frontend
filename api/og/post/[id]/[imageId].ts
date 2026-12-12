/**
 * 1200×630 share card for one public post photo.
 * The photo fills the canvas (blurred, darkened) and the full flyer sits on top.
 * A miss returns the branded card instead.
 * The finished card is a JPEG. Node (not the edge runtime) so the draw has enough
 * CPU to finish, and so Vercel's CDN will store the response. Edge responses were
 * a cache MISS on every Facebook scrape.
 * Drawn with @vercel/og 0.6 (Satori). Newer builds of that package pull in Node's
 * module loader, which the edge runtime refuses; this route no longer uses edge.
 */
import React from "react";
import { ImageResponse } from "@vercel/og";
import { framedImageType, FRAME_HEIGHT, FRAME_WIDTH, POST_ID_SAFE } from "../../../../src/share/frame.js";
import { LOGO_PNG } from "../../logo.js";
import { pngToJpeg } from "../../jpeg.js";
import { renderFramedPng } from "../../renderCard.js";

export const config = {
  runtime: "nodejs",
  maxDuration: 15,
};

/** A year on the browser and on the Vercel CDN. No Vary, no cookie. */
const YEAR = "public, max-age=31536000, immutable";
const CDN_YEAR = "public, s-maxage=31536000, immutable";

const SITE = "https://stayblz-app.com";
const API = "https://api.stayblz-app.com";
const MAX_BYTES = 12_000_000;
const FALLBACK = "/share/stayblz-og.png";

/** Parallel Facebook scrapes share one draw instead of starting three. */
const drawing = new Map<string, Promise<Uint8Array>>();

function drawOnce(key: string, bytes: Uint8Array, type: string): Promise<Uint8Array> {
  const pending = drawing.get(key);
  if (pending) return pending;
  const job = renderFramedPng(bytes, type)
    .then((png) => (framedImageType() === "image/jpeg" ? pngToJpeg(png) : png))
    .finally(() => drawing.delete(key));
  drawing.set(key, job);
  return job;
}

function requestUrl(request: Request): URL {
  try {
    return new URL(request.url);
  } catch {
    return new URL(request.url, SITE);
  }
}

function ids(request: Request): { postId: string; imageId: string } | null {
  const parts = requestUrl(request).pathname.split("/").filter(Boolean);
  if (parts.length < 5 || parts[0] !== "api" || parts[1] !== "og" || parts[2] !== "post") return null;
  let postId = "";
  let imageId = "";
  try {
    postId = decodeURIComponent(parts[3]);
    imageId = decodeURIComponent(parts[4]);
  } catch {
    return null;
  }
  if (!POST_ID_SAFE.test(postId) || !POST_ID_SAFE.test(imageId)) return null;
  return { postId, imageId };
}

function cardHeaders(type: string, bytes: number, stay: "framed" | "fallback"): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": type,
    "content-length": String(bytes),
    "cache-control": stay === "framed" ? YEAR : "public, max-age=120",
    "x-stayblz-og": stay,
  };
  if (stay === "framed") {
    headers["cdn-cache-control"] = CDN_YEAR;
    headers["vercel-cdn-cache-control"] = CDN_YEAR;
  }
  return headers;
}

function plainCard(): Response {
  const card = React.createElement(
    "div",
    {
      style: {
        width: "1200px",
        height: "630px",
        display: "flex",
        background: "#000000",
        alignItems: "center",
        justifyContent: "center",
      },
    },
    React.createElement("img", { src: LOGO_PNG, width: 84, height: 96 }),
  );
  return new ImageResponse(card, {
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    headers: { "cache-control": "public, max-age=120", "x-stayblz-og": "fallback" },
  });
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
          "x-stayblz-og": "fallback",
        },
      });
    }
  } catch {
    /* The branded file is the backup. */
  }
  return plainCard();
}

export default async function handler(request: Request): Promise<Response> {
  const found = ids(request);
  if (!found) return fallback();
  const source = `${API}/api/public/posts/${found.postId}/images/${found.imageId}`;
  try {
    const response = await fetch(source, { headers: { accept: "image/*" }, signal: AbortSignal.timeout(8000) });
    const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    let host = "";
    try {
      host = new URL(response.url).hostname;
    } catch {
      host = "";
    }
    if (!response.ok || !type.startsWith("image/") || (host !== "stayblz-app.com" && host !== "api.stayblz-app.com")) return fallback();
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) return fallback();
    const body = await drawOnce(`${found.postId}/${found.imageId}`, bytes, type);
    const cardType = framedImageType();
    return new Response(body, {
      status: 200,
      headers: cardHeaders(cardType, body.byteLength, "framed"),
    });
  } catch (error) {
    console.error("og card", error instanceof Error ? error.message : "failed");
    return fallback();
  }
}
