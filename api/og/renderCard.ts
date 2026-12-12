/**
 * 1200×630 share card.
 * The post photo, scaled to cover and blurred, fills the canvas. The same photo
 * sits on top, uncropped, at about 90% of the height, with a gold edge and a shadow.
 * A tall photo gets a side plaque (logo, stayblz.com, "The racing ledger").
 * A wide photo gets a corner badge so the mark never covers the flyer.
 * Drawn with @vercel/og 0.6 (Satori) on the edge runtime.
 */

import React from "react";
import { ImageResponse } from "@vercel/og";
import { decode as decodeJpeg } from "jpeg-js";
import { cardLayout, FRAME_HEIGHT, FRAME_WIDTH, unknownCardLayout, type CardLayout } from "../../src/share/frame.js";
import { blurAndDarken, coverDownscale, dataUrl, decodePng, encodePng, imageSize } from "./raster.js";

const GOLD = "#e0b15a";
/** Dark-splash colours from public/favicon.svg and public/startup.css. */
const IVORY = "#ecf5ef";
const TEAL = "#5fe3a9";
const LEDGER = "#8daa99";
const INK = "rgba(8,8,8,0.8)";

let crestPromise: Promise<string> | null = null;

async function readBytes(url: URL): Promise<Uint8Array> {
  if (url.protocol !== "file:") {
    const file = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!file.ok) throw new Error(`asset ${file.status}`);
    return new Uint8Array(await file.arrayBuffer());
  }
  try {
    const file = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (file.ok) return new Uint8Array(await file.arrayBuffer());
  } catch {
    /* Local Node cannot fetch file: URLs. The edge runtime can. */
  }
  const { readFile } = await import("node:fs/promises");
  return new Uint8Array(await readFile(url));
}

/** The iPhone home-screen icon: public/icons/apple-touch-icon.png */
function iconSrc(): Promise<string> {
  crestPromise ??= readBytes(new URL("../../public/icons/apple-touch-icon.png", import.meta.url))
    .catch(() => readBytes(new URL("https://stayblz-app.com/icons/apple-touch-icon.png")))
    .then((bytes) => dataUrl(bytes, "image/png"));
  return crestPromise;
}

function iconTile(src: string, size: number) {
  return el(
    "div",
    {
      style: {
        width: size,
        height: size,
        display: "flex",
        borderRadius: Math.round(size * 0.22),
        overflow: "hidden",
      },
    },
    el("img", { src, width: size, height: size }),
  );
}
const PLATE_W = 300;
const PLATE_H = 158;
const RIM = 3;

let fontPromise: Promise<ArrayBuffer | null> | null = null;

function archivo(): Promise<ArrayBuffer | null> {
  fontPromise ??= readBytes(new URL("./fonts/Archivo-SemiBold.ttf", import.meta.url))
    .then((bytes) => bytes.buffer as ArrayBuffer)
    .catch(() => null);
  return fontPromise;
}

const el = React.createElement;

function text(value: string, style: Record<string, string | number>, family: string | null) {
  return el(
    "div",
    { style: { display: "flex", ...(family ? { fontFamily: family } : {}), ...style } },
    value,
  );
}

function plateFromBytes(bytes: Uint8Array, type: string): Uint8Array | null {
  if (type === "image/jpeg" || type === "image/jpg") {
    const decoded = decodeJpeg(bytes, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 40 });
    return coverDownscale(decoded.data, decoded.width, decoded.height, PLATE_W, PLATE_H);
  }
  if (type === "image/png") {
    const decoded = decodePng(bytes);
    return coverDownscale(decoded.rgba, decoded.width, decoded.height, PLATE_W, PLATE_H);
  }
  return null;
}

/** JPEG and PNG are blurred in JS. Anything else is scaled down by the OG renderer, then blurred the same way. */
async function blurPlate(bytes: Uint8Array, type: string, picture: string, width: number, height: number): Promise<string | null> {
  try {
    let rgba = width > 0 && height > 0 ? plateFromBytes(bytes, type) : null;
    if (!rgba) {
      const known = width > 0 && height > 0;
      const scale = known ? Math.max(PLATE_W / width, PLATE_H / height) : 1;
      const dw = known ? Math.max(1, Math.round(width * scale)) : PLATE_W;
      const dh = known ? Math.max(1, Math.round(height * scale)) : PLATE_H;
      const plate = new ImageResponse(
        el(
          "div",
          {
            style: {
              width: `${PLATE_W}px`,
              height: `${PLATE_H}px`,
              display: "flex",
              position: "relative",
              background: "#111111",
              overflow: "hidden",
            },
          },
          el("img", {
            src: picture,
            width: dw,
            height: dh,
            style: known
              ? { position: "absolute", left: Math.round((PLATE_W - dw) / 2), top: Math.round((PLATE_H - dh) / 2) }
              : { objectFit: "cover", width: "100%", height: "100%" },
          }),
        ),
        { width: PLATE_W, height: PLATE_H },
      );
      const decoded = decodePng(new Uint8Array(await plate.arrayBuffer()));
      rgba = coverDownscale(decoded.rgba, decoded.width, decoded.height, PLATE_W, PLATE_H);
    }
    blurAndDarken(rgba, PLATE_W, PLATE_H);
    return dataUrl(encodePng(PLATE_W, PLATE_H, rgba), "image/png");
  } catch {
    return null;
  }
}

function flyerLayers(picture: string, layout: CardLayout, fitted: boolean) {
  const { x, y, width, height } = layout.flyer;
  const photo = fitted
    ? el("img", { src: picture, width, height })
    : el("img", { src: picture, width, height, style: { objectFit: "contain" } });
  return [
    el("div", {
      style: {
        position: "absolute",
        left: x - RIM,
        top: y - RIM,
        width: width + RIM * 2,
        height: height + RIM * 2,
        display: "flex",
        background: GOLD,
        borderRadius: 16,
        boxShadow: "0 22px 48px rgba(0,0,0,0.55)",
      },
    }),
    el(
      "div",
      {
        style: {
          position: "absolute",
          left: x,
          top: y,
          width,
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          borderRadius: 13,
          background: "#111111",
        },
      },
      photo,
    ),
  ];
}

function wordmark(family: string | null) {
  return el(
    "div",
    { style: { display: "flex", alignItems: "flex-end", marginTop: 14 } },
    text("STAYBLZ", { color: IVORY, fontSize: 20, letterSpacing: 2.8, fontWeight: 600, lineHeight: 1 }, family),
    text(".", { color: TEAL, fontSize: 20, fontWeight: 600, lineHeight: 1 }, family),
  );
}

function brand(layout: CardLayout, family: string | null, crest: string) {
  const { x, y, width, height } = layout.brand;
  if (layout.mode === "badge") {
    return el(
      "div",
      {
        style: {
          position: "absolute",
          left: x,
          top: y,
          width,
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 18,
          boxShadow: "0 10px 24px rgba(0,0,0,0.45)",
        },
      },
      iconTile(crest, width),
    );
  }
  return el(
    "div",
    {
      style: {
        position: "absolute",
        left: x,
        top: y,
        width,
        height,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: INK,
        border: `2px solid ${GOLD}`,
        borderRadius: 18,
        boxShadow: "0 18px 40px rgba(0,0,0,0.45)",
      },
    },
    iconTile(crest, 124),
    wordmark(family),
    text("THE RACING LEDGER", { color: LEDGER, fontSize: 11, letterSpacing: 1.6, marginTop: 8, fontWeight: 600 }, family),
    el("div", { style: { display: "flex", width: 56, height: 2, background: GOLD, marginTop: 16, marginBottom: 14 } }),
    text("stayblz.com", { color: GOLD, fontSize: 18, letterSpacing: 0.3, fontWeight: 600 }, family),
  );
}

function cardElement(picture: string, plate: string | null, layout: CardLayout, family: string | null, fitted: boolean, crest: string) {
  const layers = [
    plate
      ? el("img", { src: plate, width: FRAME_WIDTH, height: FRAME_HEIGHT, style: { position: "absolute", left: 0, top: 0 } })
      : null,
    el("div", {
      style: {
        position: "absolute",
        left: 0,
        top: 0,
        width: FRAME_WIDTH,
        height: FRAME_HEIGHT,
        display: "flex",
        backgroundImage: "linear-gradient(90deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.08) 24%, rgba(0,0,0,0.08) 76%, rgba(0,0,0,0.5) 100%)",
      },
    }),
    el("div", {
      style: {
        position: "absolute",
        left: 0,
        top: 0,
        width: FRAME_WIDTH,
        height: FRAME_HEIGHT,
        display: "flex",
        backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 78%, rgba(0,0,0,0.42) 100%)",
      },
    }),
    brand(layout, family, crest),
    ...flyerLayers(picture, layout, fitted),
  ].filter((layer) => layer != null);
  return el(
    "div",
    {
      style: {
        width: "1200px",
        height: "630px",
        display: "flex",
        position: "relative",
        overflow: "hidden",
        background: "#12100c",
      },
    },
    ...layers,
  );
}

async function draw(picture: string, plate: string | null, layout: CardLayout, fitted: boolean, font: ArrayBuffer | null, crest: string): Promise<Uint8Array> {
  const family = font ? "Archivo" : null;
  const rendered = new ImageResponse(cardElement(picture, plate, layout, family, fitted, crest), {
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    fonts: font ? [{ name: "Archivo", data: font, weight: 600, style: "normal" }] : undefined,
  });
  return new Uint8Array(await rendered.arrayBuffer());
}

/** The framed PNG for one post photo. */
export async function renderFramedPng(bytes: Uint8Array, type: string): Promise<Uint8Array> {
  const size = imageSize(bytes);
  const picture = dataUrl(bytes, type || "image/jpeg");
  const layout = size ? cardLayout(size.width, size.height) : unknownCardLayout();
  if (!layout) throw new Error("layout");
  const plate = await blurPlate(bytes, (type || "").toLowerCase(), picture, size?.width ?? 0, size?.height ?? 0);
  const [font, crest] = await Promise.all([archivo(), iconSrc()]);
  try {
    return await draw(picture, plate, layout, Boolean(size), font, crest);
  } catch (error) {
    if (!font) throw error;
    return draw(picture, plate, layout, Boolean(size), null, crest);
  }
}
