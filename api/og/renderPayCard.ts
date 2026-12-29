/**
 * 1200×630 invoice share card. Layout follows a QuickBooks invoice summary:
 * company name, invoice number, due date, balance due, and a View invoice
 * action. Stayblz light glass colours, Archivo type, teal-to-blue accent.
 * Client name and line items are never drawn.
 */

import React from "react";
import { ImageResponse } from "@vercel/og";
import {
  formatPayDueOn,
  payBalanceLabel,
  payDisplayAmount,
  payStatusLabel,
  type PayPreview,
} from "../../src/share/payPreview.js";

export const PAY_CARD_WIDTH = 1200;
export const PAY_CARD_HEIGHT = 630;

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

type Fonts = {
  regular: ArrayBuffer | null;
  semibold: ArrayBuffer | null;
  bold: ArrayBuffer | null;
  extrabold: ArrayBuffer | null;
};

let fontsPromise: Promise<Fonts> | null = null;
let crestPromise: Promise<string | null> | null = null;

async function readBytes(url: URL): Promise<Uint8Array> {
  if (url.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    return new Uint8Array(await readFile(url));
  }
  const file = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!file.ok) throw new Error(`asset ${file.status}`);
  return new Uint8Array(await file.arrayBuffer());
}

function toBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function loadFont(name: string): Promise<ArrayBuffer | null> {
  try {
    return toBuffer(await readBytes(new URL(`./fonts/${name}`, import.meta.url)));
  } catch {
    return null;
  }
}

function fonts(): Promise<Fonts> {
  fontsPromise ??= Promise.all([
    loadFont("Archivo-Regular.ttf"),
    loadFont("Archivo-SemiBold.ttf"),
    loadFont("Archivo-Bold.ttf"),
    loadFont("Archivo-ExtraBold.ttf"),
  ]).then(([regular, semibold, bold, extrabold]) => ({ regular, semibold, bold, extrabold }));
  return fontsPromise;
}

function crestSrc(): Promise<string | null> {
  crestPromise ??= readBytes(new URL("../../public/icons/apple-touch-icon.png", import.meta.url))
    .catch(() => readBytes(new URL("https://stayblz-app.com/icons/apple-touch-icon.png")))
    .then((bytes) => {
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return `data:image/png;base64,${btoa(binary)}`;
    })
    .catch(() => null);
  return crestPromise;
}

function family(weight: 400 | 600 | 700 | 800, loaded: Fonts): string | undefined {
  if (weight >= 800 && loaded.extrabold) return "Archivo ExtraBold";
  if (weight >= 700 && loaded.bold) return "Archivo Bold";
  if (weight >= 600 && loaded.semibold) return "Archivo SemiBold";
  if (loaded.regular) return "Archivo";
  return undefined;
}

function text(
  value: string,
  style: Record<string, string | number>,
  loaded: Fonts,
  weight: 400 | 600 | 700 | 800 = 600,
) {
  const fontFamily = family(weight, loaded);
  return el("div", { style: { display: "flex", ...(fontFamily ? { fontFamily } : {}), ...style } }, value);
}

function barnSize(name: string, withAmount: boolean): number {
  const length = name.length;
  if (length <= 18) return withAmount ? 48 : 64;
  if (length <= 28) return withAmount ? 42 : 54;
  if (length <= 42) return withAmount ? 36 : 44;
  return withAmount ? 32 : 36;
}

function clipName(name: string): string {
  if (name.length <= 80) return name;
  return `${name.slice(0, 79).trimEnd()}…`;
}

function emptyPreview(): PayPreview {
  return {
    barnName: null,
    amountDueCents: null,
    invoiceNumber: null,
    dueOn: null,
    status: null,
    message: "Thank you for your business.",
  };
}

function cardElement(preview: PayPreview, loaded: Fonts, crest: string | null) {
  const barn = preview.barnName ? clipName(preview.barnName) : "Stayblz invoice";
  const amount = payDisplayAmount(preview);
  const due = preview.dueOn ? formatPayDueOn(preview.dueOn) : null;
  const status = payStatusLabel(preview.status);
  const invoice = preview.invoiceNumber ? `Invoice ${preview.invoiceNumber}` : "Invoice";
  const balance = payBalanceLabel(preview);
  const heroIsAmount = Boolean(amount);

  return el(
    "div",
    {
      style: {
        width: PAY_CARD_WIDTH,
        height: PAY_CARD_HEIGHT,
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
        text("INVOICE", { color: ACCENT_TEXT, fontSize: 22, letterSpacing: 3.2, fontWeight: 700 }, loaded, 700),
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
        {
          style: {
            display: "flex",
            width: 1040,
            maxWidth: 1040,
          },
        },
        text(barn, {
          color: TEXT,
          fontSize: barnSize(barn, heroIsAmount),
          fontWeight: 800,
          lineHeight: 1.12,
          letterSpacing: -1.2,
          width: 1040,
        }, loaded, 800),
      ),
      el(
        "div",
        { style: { display: "flex", alignItems: "center", marginTop: 14 } },
        text(invoice, { color: TEXT_2, fontSize: 26, fontWeight: 600 }, loaded, 600),
        due
          ? text(`Due ${due}`, { color: TEXT_2, fontSize: 26, fontWeight: 600, marginLeft: 22 }, loaded, 600)
          : null,
        status
          ? text(status, {
              color: ACCENT_TEXT,
              fontSize: 22,
              fontWeight: 700,
              marginLeft: 22,
            }, loaded, 700)
          : null,
      ),
      amount
        ? el(
            "div",
            { style: { display: "flex", flexDirection: "column", marginTop: 22 } },
            text(balance.toUpperCase(), { color: MUTED, fontSize: 18, letterSpacing: 2.4, fontWeight: 700 }, loaded, 700),
            text(amount, {
              color: TEXT,
              fontSize: 84,
              fontWeight: 800,
              letterSpacing: -2,
              lineHeight: 1,
              marginTop: 6,
            }, loaded, 800),
          )
        : el("div", { style: { display: "flex", height: 18 } }),
      preview.message
        ? el(
            "div",
            {
              style: {
                display: "flex",
                width: 1040,
                marginTop: 18,
              },
            },
            text(preview.message, {
              color: TEXT_2,
              fontSize: 24,
              fontWeight: 600,
              lineHeight: 1.3,
              width: 1040,
            }, loaded, 600),
          )
        : null,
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
          text("View invoice", { color: "#ffffff", fontSize: 28, fontWeight: 700 }, loaded, 700),
        ),
        text("stayblz-app.com", { color: MUTED, fontSize: 22, fontWeight: 600 }, loaded, 600),
      ),
    ),
  );
}

function fontList(loaded: Fonts) {
  const list: { name: string; data: ArrayBuffer; weight: 400 | 600 | 700 | 800; style: "normal" }[] = [];
  if (loaded.regular) list.push({ name: "Archivo", data: loaded.regular, weight: 400, style: "normal" });
  if (loaded.semibold) list.push({ name: "Archivo SemiBold", data: loaded.semibold, weight: 600, style: "normal" });
  if (loaded.bold) list.push({ name: "Archivo Bold", data: loaded.bold, weight: 700, style: "normal" });
  if (loaded.extrabold) list.push({ name: "Archivo ExtraBold", data: loaded.extrabold, weight: 800, style: "normal" });
  return list;
}

/** PNG bytes for one invoice preview. A blank preview draws the fallback card. */
export async function renderPayCardPng(preview?: PayPreview | null): Promise<Uint8Array> {
  const loaded = await fonts();
  const crest = await crestSrc();
  const drawn = preview ?? emptyPreview();
  const rendered = new ImageResponse(cardElement(drawn, loaded, crest), {
    width: PAY_CARD_WIDTH,
    height: PAY_CARD_HEIGHT,
    fonts: fontList(loaded),
  });
  return new Uint8Array(await rendered.arrayBuffer());
}
