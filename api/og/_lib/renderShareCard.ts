/**
 * Shared 1200×630 Stayblz share card. Later private-link types reuse this
 * layout: kicker, hero, one supporting line, and a clear action. Callers
 * pass only the safe preview fields for that link type.
 */

import React from "react";
import { ImageResponse } from "@vercel/og";

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

const BG = "#eef2f9";
const CARD = "rgba(255,255,255,0.92)";
const TEXT = "#0b1324";
const TEXT_2 = "#334155";
const MUTED = "#5b6b80";
const ACCENT = "#0d9f74";
const ACCENT_2 = "#3b6cf6";
const ACCENT_TEXT = "#0b7d5c";
const LINE = "rgba(15,23,42,0.10)";

const el = React.createElement;

export type ShareCardCopy = {
  kicker: string;
  hero: string;
  line: string;
  action: string;
};

type Fonts = {
  semibold: ArrayBuffer | null;
  bold: ArrayBuffer | null;
  extrabold: ArrayBuffer | null;
};

let fontsPromise: Promise<Fonts> | null = null;
let crestPromise: Promise<string | null> | null = null;

async function readBytes(url: URL): Promise<Uint8Array> {
  const file = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!file.ok) throw new Error(`asset ${file.status}`);
  return new Uint8Array(await file.arrayBuffer());
}

function toBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function loadFont(url: URL): Promise<ArrayBuffer | null> {
  try {
    return toBuffer(await readBytes(url));
  } catch {
    return null;
  }
}

function fonts(): Promise<Fonts> {
  fontsPromise ??= Promise.all([
    loadFont(new URL("./fonts/Archivo-SemiBold.ttf", import.meta.url)),
    loadFont(new URL("./fonts/Archivo-Bold.ttf", import.meta.url)),
    loadFont(new URL("./fonts/Archivo-ExtraBold.ttf", import.meta.url)),
  ]).then(([semibold, bold, extrabold]) => ({ semibold, bold, extrabold }));
  return fontsPromise;
}

function crestSrc(): Promise<string | null> {
  crestPromise ??= readBytes(new URL("../../../public/icons/apple-touch-icon.png", import.meta.url))
    .catch(() => readBytes(new URL("https://stayblz-app.com/icons/apple-touch-icon.png")))
    .then((bytes) => {
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return `data:image/png;base64,${btoa(binary)}`;
    })
    .catch(() => null);
  return crestPromise;
}

function family(weight: 600 | 700 | 800, loaded: Fonts): string | undefined {
  if (weight >= 800 && loaded.extrabold) return "Archivo ExtraBold";
  if (weight >= 700 && loaded.bold) return "Archivo Bold";
  if (loaded.semibold) return "Archivo SemiBold";
  return undefined;
}

function text(value: string, style: Record<string, string | number>, loaded: Fonts, weight: 600 | 700 | 800 = 600) {
  const fontFamily = family(weight, loaded);
  return el("div", { style: { display: "flex", ...(fontFamily ? { fontFamily } : {}), ...style } }, value);
}

function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

function heroSize(name: string): number {
  if (name.length <= 18) return 64;
  if (name.length <= 28) return 54;
  if (name.length <= 42) return 44;
  return 36;
}

function cardElement(copy: ShareCardCopy, loaded: Fonts, crest: string | null) {
  const hero = clip(copy.hero, 80);
  return el(
    "div",
    {
      style: {
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        display: "flex",
        position: "relative",
        overflow: "hidden",
        background: BG,
        padding: 36,
      },
    },
    el("div", {
      style: {
        position: "absolute",
        left: -80,
        top: -120,
        width: 420,
        height: 420,
        display: "flex",
        borderRadius: 420,
        background: "radial-gradient(circle, rgba(13,159,116,0.22) 0%, rgba(13,159,116,0) 70%)",
      },
    }),
    el("div", {
      style: {
        position: "absolute",
        right: -60,
        bottom: -140,
        width: 460,
        height: 460,
        display: "flex",
        borderRadius: 460,
        background: "radial-gradient(circle, rgba(59,108,246,0.20) 0%, rgba(59,108,246,0) 70%)",
      },
    }),
    el(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          background: CARD,
          border: `1px solid ${LINE}`,
          borderRadius: 28,
          padding: "36px 44px 32px",
          boxShadow: "0 24px 50px -28px rgba(30,41,59,0.35)",
        },
      },
      el(
        "div",
        { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
        el(
          "div",
          { style: { display: "flex", alignItems: "center" } },
          crest
            ? el("img", {
                src: crest,
                width: 52,
                height: 52,
                style: { borderRadius: 14, marginRight: 14 },
              })
            : null,
          text("STAYBLZ", { color: TEXT, fontSize: 26, letterSpacing: 2.4, fontWeight: 700 }, loaded, 700),
          text(".", { color: ACCENT, fontSize: 26, fontWeight: 700 }, loaded, 700),
        ),
        text(clip(copy.kicker, 28).toUpperCase(), { color: ACCENT_TEXT, fontSize: 22, letterSpacing: 3.2, fontWeight: 700 }, loaded, 700),
      ),
      el("div", {
        style: {
          display: "flex",
          height: 4,
          width: 120,
          marginTop: 22,
          marginBottom: 22,
          borderRadius: 4,
          background: `linear-gradient(90deg, ${ACCENT}, ${ACCENT_2})`,
        },
      }),
      el(
        "div",
        { style: { display: "flex", width: 1040, maxWidth: 1040 } },
        text(
          hero,
          {
            color: TEXT,
            fontSize: heroSize(hero),
            fontWeight: 800,
            lineHeight: 1.12,
            letterSpacing: -1.2,
            width: 1040,
          },
          loaded,
          800,
        ),
      ),
      el(
        "div",
        { style: { display: "flex", width: 1040, marginTop: 18 } },
        text(clip(copy.line, 90), { color: TEXT_2, fontSize: 28, fontWeight: 600, width: 1040 }, loaded, 600),
      ),
      el(
        "div",
        {
          style: {
            display: "flex",
            marginTop: "auto",
            alignItems: "center",
            justifyContent: "space-between",
          },
        },
        el(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: 64,
              paddingLeft: 32,
              paddingRight: 32,
              borderRadius: 16,
              background: `linear-gradient(135deg, ${ACCENT}, ${ACCENT_2})`,
            },
          },
          text(clip(copy.action, 24), { color: "#ffffff", fontSize: 28, fontWeight: 700 }, loaded, 700),
        ),
        text("stayblz-app.com", { color: MUTED, fontSize: 22, fontWeight: 600 }, loaded, 600),
      ),
    ),
  );
}

function fontList(loaded: Fonts) {
  const list: { name: string; data: ArrayBuffer; weight: 600 | 700 | 800; style: "normal" }[] = [];
  if (loaded.semibold) list.push({ name: "Archivo SemiBold", data: loaded.semibold, weight: 600, style: "normal" });
  if (loaded.bold) list.push({ name: "Archivo Bold", data: loaded.bold, weight: 700, style: "normal" });
  if (loaded.extrabold) list.push({ name: "Archivo ExtraBold", data: loaded.extrabold, weight: 800, style: "normal" });
  return list;
}

export const REPRO_FALLBACK_CARD: ShareCardCopy = {
  kicker: "Reproduction",
  hero: "Stayblz barn",
  line: "Reproduction update",
  action: "View update",
};

/** PNG bytes for one share card. */
export async function renderShareCardPng(copy: ShareCardCopy): Promise<Uint8Array> {
  const loaded = await fonts();
  const crest = await crestSrc();
  const rendered = new ImageResponse(cardElement(copy, loaded, crest), {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    fonts: fontList(loaded),
  });
  return new Uint8Array(await rendered.arrayBuffer());
}
