/**
 * Shared helpers for private token links (pay, reproduction reports, handoffs,
 * invites). Crawlers and forwarded copies must not index these pages.
 */
import type { ShareMeta } from "./ogDocument";
import { injectShareMeta } from "./ogDocument";

export const PRIVATE_SHARE_ROBOTS = "noindex, nofollow";

/** Injects preview tags and keeps a private share page out of search indexes. */
export function injectPrivateShareMeta(html: string, meta: ShareMeta): string {
  const withShare = injectShareMeta(html, meta);
  const robots = `<meta name="robots" content="${PRIVATE_SHARE_ROBOTS}" />`;
  if (/<meta\s+name="robots"/i.test(withShare)) {
    return withShare.replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, robots);
  }
  if (withShare.includes("</head>")) return withShare.replace("</head>", `    ${robots}\n  </head>`);
  return `${robots}${withShare}`;
}

export function privateShareHtml(meta: ShareMeta): string {
  const escape = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const width = meta.imageWidth ?? 1200;
  const height = meta.imageHeight ?? 630;
  const imageType = meta.imageType ?? "image/png";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escape(meta.title)}</title>
<meta name="description" content="${escape(meta.description)}">
<meta name="robots" content="${PRIVATE_SHARE_ROBOTS}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Stayblz">
<meta property="og:title" content="${escape(meta.title)}">
<meta property="og:description" content="${escape(meta.description)}">
<meta property="og:image" content="${escape(meta.image)}">
<meta property="og:image:secure_url" content="${escape(meta.image)}">
<meta property="og:image:type" content="${escape(imageType)}">
<meta property="og:image:width" content="${width}">
<meta property="og:image:height" content="${height}">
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
