/**
 * The 1200×630 Facebook card: the whole flyer, contained, inside a thin gold frame.
 * Shared by the preview tags and by tests. No browser or Node APIs.
 */

import { POST_ID } from "./links.js";

export const POST_ID_SAFE = POST_ID;

export const FRAME_WIDTH = 1200;
export const FRAME_HEIGHT = 630;
/** Pixels inside the double gold line. The flyer is fitted into this box and never cropped. */
export const FRAME_BOX = { width: 1140, height: 570 };

const IMAGE_IN_URL = /\/api\/public\/posts\/([^/?#]+)\/images\/([^/?#]+)/;

/** The image id in a public post photo URL, or null when this is not that post's picture. */
export function publicImageId(url: string, postId: string): string | null {
  const match = url.match(IMAGE_IN_URL);
  if (!match) return null;
  const id = decodeURIComponent(match[1]);
  const imageId = decodeURIComponent(match[2]);
  if (id !== postId || !POST_ID.test(id) || !POST_ID.test(imageId)) return null;
  return imageId;
}

/** Scale a photo so both sides fit. The smaller axis keeps its full length. */
export function containSize(
  width: number,
  height: number,
  maxWidth = FRAME_BOX.width,
  maxHeight = FRAME_BOX.height,
): { width: number; height: number } | null {
  if (!(width > 0) || !(height > 0) || !(maxWidth > 0) || !(maxHeight > 0)) return null;
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function framedImageUrl(origin: string, postId: string, imageId: string): string {
  return `${origin.replace(/\/+$/, "")}/api/og/post/${postId}/${imageId}`;
}
