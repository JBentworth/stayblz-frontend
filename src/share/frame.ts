/**
 * The 1200×630 Facebook card. The flyer is contained (never cropped) at about
 * 90% of the card height. A portrait or square photo gets a side plaque in the
 * spare width; a wide photo gets a corner badge instead. Shared by the card
 * renderer and by tests. No browser or Node APIs.
 */

import { POST_ID } from "./links.js";

export const POST_ID_SAFE = POST_ID;

export const FRAME_WIDTH = 1200;
export const FRAME_HEIGHT = 630;
/** Keep the flyer and the mark off the edges Facebook may trim on a phone. */
export const FRAME_EDGE = 36;
/** The largest uncropped flyer: about 90% of the card height, inside the side margin. */
export const FRAME_BOX = { width: FRAME_WIDTH - FRAME_EDGE * 2, height: 568 };

const PANEL_W = 196;
const PANEL_GAP = 24;
/** Side plaque: about 60–65% of the flyer, so the crest and wordmark have room. */
const PLAQUE_RATIO = 0.63;
const BADGE = 76;
const BADGE_GAP = 16;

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

/**
 * The framed card is a JPEG unless STAYBLZ_OG_JPEG is 0, false, or off.
 * The same flag is read by the preview tags and by the image function.
 */
export function framedImageType(): "image/jpeg" | "image/png" {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.STAYBLZ_OG_JPEG;
  if (env === "0" || env === "false" || env === "off") return "image/png";
  return "image/jpeg";
}

export type FrameBox = { x: number; y: number; width: number; height: number };

export type CardLayout = {
  /** panel: a plaque beside a tall flyer. badge: a corner mark when the photo is wide. */
  mode: "panel" | "badge";
  flyer: FrameBox;
  brand: FrameBox;
};

const box = (x: number, y: number, width: number, height: number): FrameBox => ({ x, y, width, height });

/** True when the two rectangles stay at least `gap` pixels apart. */
export function boxesSeparated(a: FrameBox, b: FrameBox, gap = 0): boolean {
  return (
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

/**
 * Where the sharp flyer and the Stayblz mark sit.
 * The flyer keeps its aspect ratio. The mark is placed in the margin, never on the flyer.
 */
export function cardLayout(width: number, height: number): CardLayout | null {
  const fitted = containSize(width, height);
  if (!fitted) return null;
  const aspect = width / height;
  const y = Math.round((FRAME_HEIGHT - fitted.height) / 2);
  if (aspect < 1.45 && fitted.width + PANEL_GAP + PANEL_W <= FRAME_BOX.width) {
    const groupW = fitted.width + PANEL_GAP + PANEL_W;
    const x = Math.round((FRAME_WIDTH - groupW) / 2);
    const plaqueH = Math.round(fitted.height * PLAQUE_RATIO);
    const plaqueY = y + Math.round((fitted.height - plaqueH) / 2);
    return {
      mode: "panel",
      flyer: box(x, y, fitted.width, fitted.height),
      brand: box(x + fitted.width + PANEL_GAP, plaqueY, PANEL_W, plaqueH),
    };
  }
  const badge = box(FRAME_WIDTH - FRAME_EDGE - BADGE, FRAME_HEIGHT - FRAME_EDGE - BADGE, BADGE, BADGE);
  let flyer = box(Math.round((FRAME_WIDTH - fitted.width) / 2), y, fitted.width, fitted.height);
  if (!boxesSeparated(flyer, badge, BADGE_GAP)) {
    const shift = flyer.x + flyer.width + BADGE_GAP - badge.x;
    if (shift > 0 && flyer.x - shift >= FRAME_EDGE) {
      flyer = { ...flyer, x: flyer.x - shift };
    } else {
      const shrunk = containSize(width, height, badge.x - BADGE_GAP - FRAME_EDGE, FRAME_BOX.height);
      if (!shrunk) return null;
      flyer = box(FRAME_EDGE, Math.round((FRAME_HEIGHT - shrunk.height) / 2), shrunk.width, shrunk.height);
    }
  }
  if (!boxesSeparated(flyer, badge, BADGE_GAP)) {
    const lifted = { ...badge, y: FRAME_EDGE };
    const shrunk = containSize(width, height, lifted.x - BADGE_GAP - FRAME_EDGE, FRAME_BOX.height);
    if (!shrunk) return null;
    flyer = box(FRAME_EDGE, Math.round((FRAME_HEIGHT - shrunk.height) / 2), shrunk.width, shrunk.height);
    return { mode: "badge", flyer, brand: lifted };
  }
  return { mode: "badge", flyer, brand: badge };
}

/** A contain box and a corner badge when the photo's pixel size could not be read. */
export function unknownCardLayout(): CardLayout {
  const width = FRAME_BOX.width - BADGE - BADGE_GAP;
  const height = FRAME_BOX.height;
  return {
    mode: "badge",
    flyer: box(FRAME_EDGE, Math.round((FRAME_HEIGHT - height) / 2), width, height),
    brand: box(FRAME_WIDTH - FRAME_EDGE - BADGE, FRAME_HEIGHT - FRAME_EDGE - BADGE, BADGE, BADGE),
  };
}
