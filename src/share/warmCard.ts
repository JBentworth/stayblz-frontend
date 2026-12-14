/**
 * Ask the CDN to draw a post's share card before anyone shares it.
 * On unless a build sets VITE_STAYBLZ_OG_JPEG to 0, false, or off
 * (the same switch as STAYBLZ_OG_JPEG on the server).
 */

import { framedImageUrl } from "./frame.js";
import { POST_ID } from "./links.js";

function warmOff(): boolean {
  const vite = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_STAYBLZ_OG_JPEG;
  const server = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.STAYBLZ_OG_JPEG;
  const flag = vite !== undefined && vite !== "" ? vite : server;
  return flag === "0" || flag === "false" || flag === "off";
}

/** Fire-and-forget. A failed warm-up only means the first share draws the card. */
export function warmFramedCards(postId: string, imageIds: string[]): void {
  if (warmOff() || typeof fetch !== "function" || !POST_ID.test(postId)) return;
  const origin = typeof location === "undefined" ? "" : location.origin;
  if (!origin) return;
  for (const imageId of imageIds) {
    if (!POST_ID.test(imageId)) continue;
    void fetch(framedImageUrl(origin, postId, imageId), { method: "GET", credentials: "omit" }).catch(() => undefined);
  }
}
