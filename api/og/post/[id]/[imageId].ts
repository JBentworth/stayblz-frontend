/**
 * 1200×630 share card for one public post photo.
 * The photo fills the canvas (blurred, darkened) and the full flyer sits on top.
 * A miss returns the branded card instead. Successful cards are cached immutable,
 * keyed by the image id.
 * Drawn with @vercel/og 0.6 (Satori) on the edge runtime. Newer builds of that
 * package pull in Node's module loader, which the edge runtime refuses.
 */
import React from "react";
import { ImageResponse } from "@vercel/og";
import { FRAME_HEIGHT, FRAME_WIDTH, POST_ID_SAFE } from "../../../../src/share/frame.js";
import { LOGO_PNG } from "../../logo.js";
import { renderFramedPng } from "../../renderCard.js";

export const config = {
  runtime: "edge",
};

const SITE = "https://stayblz-app.com";
const MAX_BYTES = 12_000_000;
const FALLBACK = "/share/stayblz-og.png";

function ids(request: Request): { postId: string; imageId: string } | null {
  const parts = new URL(request.url).pathname.split("/").filter(Boolean);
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
  const source = `${SITE}/api/public/posts/${found.postId}/images/${found.imageId}`;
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
    const png = await renderFramedPng(bytes, type);
    return new Response(png, {
      status: 200,
      headers: {
        "content-type": "image/png",
        "cache-control": "public, max-age=31536000, immutable",
        "x-stayblz-og": "framed",
      },
    });
  } catch {
    return fallback();
  }
}
