/**
 * Open Graph / Twitter tags for a public post. Shared by the Vercel middleware
 * (social crawlers) and by tests. No browser or Node APIs.
 */

import { framedImageType, framedImageUrl, publicImageId, FRAME_HEIGHT, FRAME_WIDTH } from "./frame.js";
import { canonicalPostUrl, POST_ID } from "./links.js";

export const DEFAULT_SHARE_IMAGE = "https://stayblz-app.com/share/stayblz-og.png";
export const DEFAULT_SHARE_IMAGE_WIDTH = 1200;
export const DEFAULT_SHARE_IMAGE_HEIGHT = 630;

export type PublicPost = {
  id: string;
  author: { name: string; avatarUrl: string | null; type: string };
  text: string;
  images: string[];
  /** Pixel size of the first photo, when the API sent it. */
  imageWidth?: number | null;
  imageHeight?: number | null;
  horse: { id: string; name: string; breed: string; sire?: string; dam?: string; damSire?: string } | null;
  createdAt: string;
  counts: { likes: number; comments: number; shares: number };
  example?: boolean;
};

const SITE = "https://stayblz-app.com";
const GENERIC_DESCRIPTION = "Race entries and results, horse profiles you can follow, and tools for owners, trainers and stables.";

export type ShareMeta = {
  title: string;
  description: string;
  url: string;
  image: string;
  imageAlt: string;
  imageWidth?: number;
  imageHeight?: number;
  /** og:image:type, when the card image has a known format. */
  imageType?: string;
  /** og:type. Posts stay "article". Horse pages use "website". */
  ogType?: "article" | "website";
};

const str = (value: unknown, max = 4000) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);

/** https URL, or a same-origin path. Anything else is dropped. */
export function safeImageUrl(value: unknown): string | null {
  const url = str(value, 2000);
  if (!url || url.length > 2000) return null;
  if (url.startsWith("https://")) return url;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  return null;
}

/** An absolute https address Facebook can fetch. Site-relative and API-host paths become stayblz-app.com. */
export function absoluteImage(url: string | null): string {
  if (!url) return DEFAULT_SHARE_IMAGE;
  if (url.startsWith("/") && !url.startsWith("//")) return `${SITE}${url}`;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" && (parsed.hostname === "stayblz-app.com" || parsed.hostname === "api.stayblz-app.com"))
      parsed.protocol = "https:";
    if (parsed.protocol !== "https:") return DEFAULT_SHARE_IMAGE;
    if (parsed.hostname === "api.stayblz-app.com" && parsed.pathname.startsWith("/api/"))
      return `${SITE}${parsed.pathname}${parsed.search}`;
    return parsed.toString();
  } catch {
    return DEFAULT_SHARE_IMAGE;
  }
}

const positive = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : null;

/** A photo from a string URL or from `{ url | image_url | src, id, width, height }`. */
function imageRecord(value: unknown, postId: string): { url: string; width: number | null; height: number | null } | null {
  if (typeof value === "string") {
    const url = safeImageUrl(value);
    return url ? { url, width: null, height: null } : null;
  }
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const direct = safeImageUrl(row.url) || safeImageUrl(row.image_url) || safeImageUrl(row.imageUrl) || safeImageUrl(row.src);
  const id = str(row.id, 80);
  const built = !direct && POST_ID.test(postId) && POST_ID.test(id) ? `/api/public/posts/${postId}/images/${id}` : null;
  const url = direct || built;
  if (!url) return null;
  return { url, width: positive(row.width), height: positive(row.height) };
}

function collectImages(nested: Record<string, unknown>, postId: string) {
  const bags = [nested.images, nested.attachments, nested.media, nested.image_url, nested.imageUrl];
  const seen = new Set<string>();
  const images: { url: string; width: number | null; height: number | null }[] = [];
  for (const bag of bags) {
    const list = Array.isArray(bag) ? bag : bag ? [bag] : [];
    for (const item of list) {
      const image = imageRecord(item, postId);
      if (!image || seen.has(image.url)) continue;
      seen.add(image.url);
      images.push(image);
      if (images.length >= 8) return images;
    }
  }
  return images;
}

/** Reads the public post payload. Missing or odd fields become safe defaults; a missing id is null. */
export function parsePublicPost(raw: unknown): PublicPost | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  const nested = body.post && typeof body.post === "object" ? (body.post as Record<string, unknown>) : body;
  const id = str(nested.id, 80);
  if (!POST_ID.test(id)) return null;
  const author = nested.author && typeof nested.author === "object" ? (nested.author as Record<string, unknown>) : {};
  const counts = nested.counts && typeof nested.counts === "object" ? (nested.counts as Record<string, unknown>) : {};
  let horse: PublicPost["horse"] = null;
  if (nested.horse && typeof nested.horse === "object") {
    const row = nested.horse as Record<string, unknown>;
    const horseId = str(row.id, 80);
    const name = str(row.name, 120);
    if (POST_ID.test(horseId) && name) horse = { id: horseId, name, breed: str(row.breed, 80), sire: str(row.sire, 80), dam: str(row.dam, 80), damSire: str(row.damSire ?? row.dam_sire, 80) };
  }
  const pictures = collectImages(nested, id);
  const text = str(nested.text, 4000) || str(nested.body, 4000);
  const created = str(nested.created_at, 40) || str(nested.createdAt, 40);
  return {
    id,
    author: {
      name: str(author.name, 120) || "Stayblz member",
      avatarUrl: safeImageUrl(author.avatar_url) || safeImageUrl(author.avatarUrl),
      type: str(author.type, 40),
    },
    text,
    images: pictures.map((picture) => picture.url),
    imageWidth: pictures[0]?.width ?? null,
    imageHeight: pictures[0]?.height ?? null,
    horse,
    createdAt: created || "",
    counts: {
      likes: num(counts.likes),
      comments: num(counts.comments),
      shares: num(counts.shares),
    },
  };
}

function clip(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

/** Plain post text for a link preview: no markup, about 200 characters, cut on a word. */
export function shareDescription(value: string): string {
  const plain = value
    .replace(/<[^>]*>/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/[*_`~#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return "";
  if (plain.length <= 200) return plain;
  const head = plain.slice(0, 199);
  const space = head.lastIndexOf(" ");
  const cut = (space >= 80 ? head.slice(0, space) : head).replace(/[\s,.;:!?-]+$/, "");
  return `${cut}…`;
}

export function buildShareMeta(post: PublicPost | null, pageUrl?: string): ShareMeta {
  const url = post ? canonicalPostUrl(post.id) : pageUrl && pageUrl.startsWith("https://stayblz-app.com/p/") ? pageUrl.split("?")[0] : "https://stayblz-app.com/";
  if (!post) {
    return {
      title: "Stayblz",
      description: GENERIC_DESCRIPTION,
      url,
      image: DEFAULT_SHARE_IMAGE,
      imageAlt: "Stayblz, the racing ledger",
      imageWidth: DEFAULT_SHARE_IMAGE_WIDTH,
      imageHeight: DEFAULT_SHARE_IMAGE_HEIGHT,
    };
  }
  const who = post.author.name || "Someone";
  const title = clip(`${who} on Stayblz`, 70);
  const description = shareDescription(post.text) || GENERIC_DESCRIPTION;
  const photo = absoluteImage(post.images[0] ?? null);
  const branded = photo === DEFAULT_SHARE_IMAGE;
  const width = !branded && post.imageWidth && post.imageHeight ? post.imageWidth : branded ? DEFAULT_SHARE_IMAGE_WIDTH : undefined;
  const height = !branded && post.imageWidth && post.imageHeight ? post.imageHeight : branded ? DEFAULT_SHARE_IMAGE_HEIGHT : undefined;
  return {
    title,
    description,
    url,
    image: photo,
    imageAlt: branded ? "Stayblz, the racing ledger" : `Photo from ${who}'s post on Stayblz`,
    ...(width && height ? { imageWidth: width, imageHeight: height } : {}),
  };
}

/**
 * Crawlers get the framed 1200×630 card when the post has a public photo.
 * Title, description, and the generic image (a post with no photo) stay as they are.
 */
export function withFramedImage(meta: ShareMeta, post: PublicPost | null, origin: string): ShareMeta {
  const imageId = post ? publicImageId(post.images[0] ?? "", post.id) : null;
  if (!post || !imageId) {
    if (meta.image === DEFAULT_SHARE_IMAGE) return { ...meta, imageType: "image/png" };
    return meta;
  }
  return {
    ...meta,
    image: framedImageUrl(origin, post.id, imageId),
    imageWidth: FRAME_WIDTH,
    imageHeight: FRAME_HEIGHT,
    imageType: framedImageType(),
  };
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function metaTags(meta: ShareMeta): string {
  const rows = [
    `<meta property="og:type" content="${meta.ogType === "website" ? "website" : "article"}" />`,
    `<meta property="og:site_name" content="Stayblz" />`,
    `<meta property="og:title" content="${escapeAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeAttr(meta.description)}" />`,
    `<meta property="og:url" content="${escapeAttr(meta.url)}" />`,
    `<meta property="og:image" content="${escapeAttr(meta.image)}" />`,
  ];
  if (meta.imageWidth && meta.imageHeight) {
    rows.push(`<meta property="og:image:width" content="${meta.imageWidth}" />`);
    rows.push(`<meta property="og:image:height" content="${meta.imageHeight}" />`);
  }
  if (meta.image.startsWith("https://")) {
    rows.push(`<meta property="og:image:secure_url" content="${escapeAttr(meta.image)}" />`);
  }
  if (meta.imageType) rows.push(`<meta property="og:image:type" content="${escapeAttr(meta.imageType)}" />`);
  rows.push(`<meta property="og:image:alt" content="${escapeAttr(meta.imageAlt)}" />`);
  rows.push(`<meta name="twitter:card" content="summary_large_image" />`);
  rows.push(`<meta name="twitter:title" content="${escapeAttr(meta.title)}" />`);
  rows.push(`<meta name="twitter:description" content="${escapeAttr(meta.description)}" />`);
  rows.push(`<meta name="twitter:image" content="${escapeAttr(meta.image)}" />`);
  return rows.join("\n    ");
}

function isPreviewMeta(tag: string): boolean {
  return /\b(?:property|name)\s*=\s*["'](?:og:|twitter:)/i.test(tag);
}

/** Replaces the site-wide preview tags in index.html. The inline theme script is left untouched. */
export function injectShareMeta(html: string, meta: ShareMeta): string {
  const stripped = html.replace(/<meta\b[^>]*>/gi, (tag) => (isPreviewMeta(tag) ? "" : tag));
  const title = `<title>${escapeAttr(meta.title)}</title>`;
  let next = stripped.replace(/<title>[^<]*<\/title>/i, title);
  const description = `<meta name="description" content="${escapeAttr(meta.description)}" />`;
  if (/<meta\s+name="description"/i.test(next)) {
    next = next.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, description);
  }
  const block = `\n    ${metaTags(meta)}\n  `;
  if (next.includes("</head>")) return next.replace("</head>", `${block}</head>`);
  return `${block}${next}`;
}

/** A small page that shows the preview card and the tags a crawler would read. For screenshots and review. */
export function previewCardHtml(meta: ShareMeta, imageSrc: string): string {
  const rows: [string, string][] = [
    ["og:title", meta.title],
    ["og:description", meta.description],
    ["og:image", meta.image],
    ["og:url", meta.url],
    ["twitter:card", "summary_large_image"],
  ];
  if (meta.imageWidth && meta.imageHeight) rows.push(["og:image:width", String(meta.imageWidth)], ["og:image:height", String(meta.imageHeight)]);
  const list = rows
    .map(
      ([name, value]) =>
        `<div class="tag"><dt>${escapeAttr(name)}</dt><dd>${escapeAttr(value)}</dd></div>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Share preview</title>
  <style>
    body { margin: 0; background: #eef2f9; color: #0b1324; font: 15px/1.45 "Segoe UI", system-ui, sans-serif; }
    main { width: min(880px, calc(100% - 32px)); margin: 28px auto 48px; }
    h1 { font-size: 15px; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b; font-weight: 700; margin: 0 0 14px; }
    .card { background: #fff; border: 1px solid rgba(15,23,42,0.08); border-radius: 16px; overflow: hidden; box-shadow: 0 18px 40px -24px rgba(15,23,42,0.35); }
    .card img { display: block; width: 100%; aspect-ratio: 1200 / 630; object-fit: cover; background: #10271c; }
    .card div { padding: 14px 16px 16px; }
    .host { color: #64748b; font-size: 12px; letter-spacing: 0.04em; text-transform: uppercase; }
    .card strong { display: block; margin: 4px 0; font-size: 20px; letter-spacing: -0.02em; }
    .card p { margin: 0; color: #334155; }
    .tags { margin-top: 22px; display: grid; gap: 8px; }
    .tag { display: grid; grid-template-columns: 150px 1fr; gap: 12px; background: #fff; border-radius: 10px; padding: 10px 12px; border: 1px solid rgba(15,23,42,0.06); }
    dt { color: #0d9f74; font-weight: 700; font-size: 13px; }
    dd { margin: 0; overflow-wrap: anywhere; font-size: 14px; }
    .note { margin: 18px 0 0; color: #64748b; font-size: 13px; }
  </style>
</head>
<body>
  <main>
    <h1>Link preview</h1>
    <article class="card">
      <img src="${escapeAttr(imageSrc)}" alt="${escapeAttr(meta.imageAlt)}" />
      <div>
        <span class="host">stayblz-app.com</span>
        <strong>${escapeAttr(meta.title)}</strong>
        <p>${escapeAttr(meta.description)}</p>
      </div>
    </article>
    <dl class="tags">${list}</dl>
    <p class="note">Example of the tags a social crawler reads for this post. twitter:card is summary_large_image. A post with no photo uses the Stayblz share image at 1200×630.</p>
  </main>
</body>
</html>`;
}
