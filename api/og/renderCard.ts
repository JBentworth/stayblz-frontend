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
import { LOGO_PNG } from "./logo.js";
import { blurAndDarken, coverDownscale, dataUrl, decodePng, encodePng, imageSize } from "./raster.js";

const GOLD = "#e0b15a";
const IVORY = "#f6f1e6";
const INK = "rgba(8,8,8,0.8)";
const PLATE_W = 300;
const PLATE_H = 158;
const RIM = 3;

let fontPromise: Promise<ArrayBuffer | null> | null = null;

function archivo(): Promise<ArrayBuffer | null> {
  fontPromise ??= fetch(new URL("./fonts/Archivo-SemiBold.ttf", import.meta.url))
    .then((file) => (file.ok ? file.arrayBuffer() : null))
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

function brand(layout: CardLayout, family: string | null) {
  const { x, y, width, height } = layout.brand;
  if (layout.mode === "badge") {
    const markW = 50;
    const markH = 57;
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
          background: INK,
          border: `2px solid ${GOLD}`,
          borderRadius: 18,
          boxShadow: "0 10px 24px rgba(0,0,0,0.45)",
        },
      },
      el("img", { src: LOGO_PNG, width: markW, height: markH }),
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
    el("img", { src: LOGO_PNG, width: 82, height: 94 }),
    el("div", { style: { display: "flex", width: 42, height: 2, background: GOLD, marginTop: 18, marginBottom: 16 } }),
    text("stayblz.com", { color: GOLD, fontSize: 20, letterSpacing: 0.4, fontWeight: 600 }, family),
    text("THE RACING LEDGER", { color: IVORY, fontSize: 12, letterSpacing: 1.15, marginTop: 8, fontWeight: 600 }, family),
  );
}

function cardElement(picture: string, plate: string | null, layout: CardLayout, family: string | null, fitted: boolean) {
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
    brand(layout, family),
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

async function draw(picture: string, plate: string | null, layout: CardLayout, fitted: boolean, font: ArrayBuffer | null): Promise<Uint8Array> {
  const family = font ? "Archivo" : null;
  const rendered = new ImageResponse(cardElement(picture, plate, layout, family, fitted), {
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
  const font = await archivo();
  try {
    return await draw(picture, plate, layout, Boolean(size), font);
  } catch (error) {
    if (!font) throw error;
    return draw(picture, plate, layout, Boolean(size), null);
  }
}
