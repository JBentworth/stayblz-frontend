/**
 * 1200×630 share card for one public post photo.
 * The flyer is scaled to fit (nothing cropped) on black, with a thin gold frame
 * and the Stayblz mark. A miss returns the branded card instead.
 * Drawn with @vercel/og 0.6 (Satori) on the edge runtime. Newer builds of that
 * package pull in Node's module loader, which the edge runtime refuses.
 */
import React from "react";
import { ImageResponse } from "@vercel/og";
import { containSize, FRAME_BOX, FRAME_HEIGHT, FRAME_WIDTH, POST_ID_SAFE } from "../../../../src/share/frame.js";
import { LOGO_PNG } from "../../logo.js";

export const config = {
  runtime: "edge",
};

const SITE = "https://stayblz-app.com";
const GOLD = "#e0b15a";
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

function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const size = (bytes[offset + 2] << 8) + bytes[offset + 3];
    if (size < 2 || offset + 2 + size > bytes.length) break;
    const startOfFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (startOfFrame) {
      return {
        height: (bytes[offset + 5] << 8) + bytes[offset + 6],
        width: (bytes[offset + 7] << 8) + bytes[offset + 8],
      };
    }
    offset += 2 + size;
  }
  return null;
}

function dataUrl(bytes: Uint8Array, type: string): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
  }
  return `data:${type};base64,${btoa(binary)}`;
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
    const size = imageSize(bytes);
    const fitted = size ? containSize(size.width, size.height) : null;
    const picture = dataUrl(bytes, type);
    const photo = fitted
      ? React.createElement("img", { src: picture, width: fitted.width, height: fitted.height })
      : React.createElement("img", {
          src: picture,
          width: FRAME_BOX.width,
          height: FRAME_BOX.height,
          style: { objectFit: "contain" },
        });
    const card = React.createElement(
      "div",
      {
        style: {
          width: "1200px",
          height: "630px",
          display: "flex",
          background: "#000000",
          position: "relative",
        },
      },
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            position: "absolute",
            top: "14px",
            right: "14px",
            bottom: "14px",
            left: "14px",
            border: `2px solid ${GOLD}`,
            padding: "5px",
          },
        },
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              width: "100%",
              height: "100%",
              border: `1px solid ${GOLD}`,
              alignItems: "center",
              justifyContent: "center",
            },
          },
          photo,
        ),
      ),
      React.createElement("img", {
        src: LOGO_PNG,
        width: 56,
        height: 64,
        style: { position: "absolute", right: "26px", bottom: "26px" },
      }),
    );
    return new ImageResponse(card, {
      width: FRAME_WIDTH,
      height: FRAME_HEIGHT,
      headers: {
        "cache-control": "public, max-age=31536000, immutable",
        "x-stayblz-og": "framed",
      },
    });
  } catch {
    return fallback();
  }
}
