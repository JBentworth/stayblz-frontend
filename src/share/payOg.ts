/**
 * Open Graph tags for /pay/:token. Used by Vercel middleware so iMessage,
 * WhatsApp, and other crawlers can read a preview without running the app.
 * The card follows a QuickBooks invoice summary: barn, invoice number, due
 * date, and balance due when the preview endpoint sends them. Client name
 * and line items stay out.
 */
import type { ShareMeta } from "./ogDocument";
import { injectShareMeta } from "./ogDocument";
import {
  formatPayAmount,
  formatPayDueOn,
  parsePayPreview,
  type PayPreview,
} from "./payPreview";

export const PAY_SHARE_FALLBACK_IMAGE = "https://stayblz-app.com/images/og-pay.png";
export const PAY_SHARE_IMAGE_WIDTH = 1200;
export const PAY_SHARE_IMAGE_HEIGHT = 630;
export const PAY_TOKEN = /^(?:[0-9a-f]{64}|[A-Za-z0-9_-]{22})$/;

export function isPayToken(value: string): boolean {
  return PAY_TOKEN.test(value);
}

export function payShareImageUrl(token: string): string {
  // Join the card path at runtime. Middleware imports this module.
  return isPayToken(token)
    ? ["https://stayblz-app.com", "api", "og", "pay", token].join("/")
    : PAY_SHARE_FALLBACK_IMAGE;
}

export function payShareTitle(preview: PayPreview | string | null | undefined, selfServe = false): string {
  const parsed = typeof preview === "string" || preview == null ? parsePayPreview({ barnName: preview }) : preview;
  const barn = parsed.barnName;
  if (selfServe && barn && parsed.invoiceNumber) return `${barn} invoice ${parsed.invoiceNumber}`;
  if (!selfServe && barn && parsed.invoiceNumber) return `Invoice ${parsed.invoiceNumber} from ${barn}`;
  if (barn) return `Invoice from ${barn}`;
  return "Invoice on Stayblz";
}

export function payShareDescription(preview: PayPreview | string | null | undefined): string {
  const parsed = typeof preview === "string" || preview == null ? parsePayPreview({ barnName: preview }) : preview;
  const amount =
    parsed.status === "paid" ? formatPayAmount(0) : parsed.amountDueCents != null ? formatPayAmount(parsed.amountDueCents) : null;
  const due = parsed.dueOn ? formatPayDueOn(parsed.dueOn) : null;
  if (parsed.status === "paid") return due ? `Paid. Invoice was due ${due}.` : "This invoice is paid.";
  if (amount && due) return `${amount} due ${due}.`;
  if (amount) return `${amount} due.`;
  if (due) return `Due ${due}. View this invoice on Stayblz.`;
  return "View this invoice on Stayblz.";
}

export function payShareImageAlt(preview: PayPreview | string | null | undefined): string {
  const parsed = typeof preview === "string" || preview == null ? parsePayPreview({ barnName: preview }) : preview;
  return parsed.barnName ? `Invoice from ${parsed.barnName}` : "Stayblz invoice";
}

export function buildPayShareMeta(token: string, preview?: PayPreview | string | null, selfServe = false): ShareMeta {
  const safe = isPayToken(token) ? token : "";
  const parsed = typeof preview === "string" || preview == null ? parsePayPreview({ barnName: preview }) : preview;
  return {
    title: payShareTitle(parsed, selfServe),
    description: payShareDescription(parsed),
    url: safe ? `https://stayblz-app.com/pay/${safe}` : "https://stayblz-app.com/",
    image: safe ? payShareImageUrl(safe) : PAY_SHARE_FALLBACK_IMAGE,
    imageAlt: payShareImageAlt(parsed),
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

export function payShareHtml(token: string, preview?: PayPreview | string | null, selfServe = false): string {
  const meta = buildPayShareMeta(token, preview, selfServe);
  const escape = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escape(meta.title)}</title>
<meta name="description" content="${escape(meta.description)}">
<meta name="robots" content="noindex, nofollow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Stayblz">
<meta property="og:title" content="${escape(meta.title)}">
<meta property="og:description" content="${escape(meta.description)}">
<meta property="og:image" content="${escape(meta.image)}">
<meta property="og:image:secure_url" content="${escape(meta.image)}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="${PAY_SHARE_IMAGE_WIDTH}">
<meta property="og:image:height" content="${PAY_SHARE_IMAGE_HEIGHT}">
<meta property="og:image:alt" content="${escape(meta.imageAlt)}">
<meta property="og:url" content="${escape(meta.url)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escape(meta.title)}">
<meta name="twitter:description" content="${escape(meta.description)}">
<meta name="twitter:image" content="${escape(meta.image)}">
</head>
<body>
<p><a href="${escape(meta.url)}">${escape(meta.title)}</a></p>
</body>
</html>`;
}
