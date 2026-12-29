/**
 * Open Graph tags for /pay/:token. Used by Vercel middleware so iMessage,
 * WhatsApp, and other crawlers can read a preview without running the app.
 * The preview names the barn only.
 */
import type { ShareMeta } from "./ogDocument";
import { injectShareMeta } from "./ogDocument";

export const PAY_SHARE_IMAGE = "https://stayblz-app.com/images/og-pay.png";
export const PAY_SHARE_IMAGE_WIDTH = 1200;
export const PAY_SHARE_IMAGE_HEIGHT = 630;
export const PAY_TOKEN = /^(?:[0-9a-f]{64}|[A-Za-z0-9_-]{22})$/;

export function isPayToken(value: string): boolean {
  return PAY_TOKEN.test(value);
}

export function payShareTitle(barnName: string | null | undefined): string {
  const barn = String(barnName ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return barn ? `Invoice from ${barn}` : "Invoice on Stayblz";
}

export function buildPayShareMeta(token: string, barnName?: string | null): ShareMeta {
  const safe = isPayToken(token) ? token : "";
  return {
    title: payShareTitle(barnName),
    description: "Pay this invoice securely with Stayblz.",
    url: safe ? `https://stayblz-app.com/pay/${safe}` : "https://stayblz-app.com/",
    image: PAY_SHARE_IMAGE,
    imageAlt: "Stayblz invoice",
    imageWidth: PAY_SHARE_IMAGE_WIDTH,
    imageHeight: PAY_SHARE_IMAGE_HEIGHT,
    imageType: "image/png",
    ogType: "website",
  };
}

/** Injects preview tags and keeps the pay page out of search indexes. */
export function injectPayShareMeta(html: string, meta: ShareMeta): string {
  const withShare = injectShareMeta(html, meta);
  const robots = `<meta name="robots" content="noindex, nofollow" />`;
  if (/<meta\s+name="robots"/i.test(withShare)) {
    return withShare.replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, robots);
  }
  if (withShare.includes("</head>")) return withShare.replace("</head>", `    ${robots}\n  </head>`);
  return `${robots}${withShare}`;
}
