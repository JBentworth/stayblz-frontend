import { safeHttp, textOf } from "./format";
import type { HipMedia } from "./types";

const PHOTO_KEYS = ["photo_url", "image_url", "photoUrl", "imageUrl", "thumbnail_url", "thumbnailUrl"];
const VIDEO_KEYS = ["video_url", "walking_video_url", "walk_video_url", "videoUrl", "walkingVideoUrl", "walkVideoUrl"];
const LIST_KEYS = ["photo_urls", "photoUrls", "photos", "image_urls", "imageUrls", "media_urls", "mediaUrls", "images", "media"];

function mediaUrl(value: unknown): string | null {
  const raw = textOf(value);
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return safeHttp(raw);
}

function kindOf(type: string, url: string): string {
  const given = type.toLowerCase();
  if (given) return given;
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) || /youtu|vimeo|video/i.test(url)) return "walk_video";
  return "photo";
}

function pushItem(out: HipMedia[], seen: Set<string>, value: unknown, fallbackType = "") {
  if (typeof value === "string") {
    const url = mediaUrl(value);
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push({ type: kindOf(fallbackType, url), url });
    return;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const bag = value as Record<string, unknown>;
  const url = mediaUrl(bag.url ?? bag.href ?? bag.src ?? bag.photo_url ?? bag.image_url ?? bag.video_url);
  if (!url || seen.has(url)) return;
  seen.add(url);
  out.push({
    type: kindOf(textOf(bag.type ?? bag.kind) || fallbackType, url),
    url,
    host: textOf(bag.host) || null,
    credit: textOf(bag.credit) || null,
  });
}

/** Collect sale photos and walking videos from the hip fields the auction payload may send. */
export function saleMediaFrom(source: unknown): HipMedia[] {
  if (!source || typeof source !== "object") return [];
  const bag = source as Record<string, unknown>;
  const out: HipMedia[] = [];
  const seen = new Set<string>();
  for (const key of PHOTO_KEYS) pushItem(out, seen, bag[key], "photo");
  for (const key of LIST_KEYS) {
    const list = bag[key];
    if (!Array.isArray(list)) continue;
    for (const item of list) pushItem(out, seen, item);
  }
  for (const key of VIDEO_KEYS) pushItem(out, seen, bag[key], "walk_video");
  return out.sort((a, b) => Number(isSaleVideo(a)) - Number(isSaleVideo(b)));
}

export function mergeSaleMedia(...groups: Array<HipMedia[] | undefined>): HipMedia[] {
  const out: HipMedia[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    for (const item of group ?? []) {
      if (!item.url || seen.has(item.url)) continue;
      seen.add(item.url);
      out.push(item);
    }
  }
  return out;
}

export function isSaleVideo(item: HipMedia): boolean {
  const type = textOf(item.type).toLowerCase();
  return type.includes("video") || type.includes("walk") || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(item.url);
}

export function youtubeId(url: string): string {
  try {
    const parsed = new URL(url, "https://stayblz-app.com");
    if (/youtu\.be$/i.test(parsed.hostname)) return parsed.pathname.replace(/^\//, "");
    if (/youtube\.com$/i.test(parsed.hostname.replace(/^www\./, ""))) return parsed.searchParams.get("v") ?? "";
  } catch {
    return "";
  }
  return "";
}

export function canPlaySaleVideo(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    const parsed = new URL(url);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}
