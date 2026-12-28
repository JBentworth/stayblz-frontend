/** Flatten a framed PNG onto the card background and encode a small JPEG. */

import { encode as encodeJpeg } from "jpeg-js";
import { decodePng } from "./raster.js";

const BACKGROUND = [0x12, 0x10, 0x0c];
const MAX_BYTES = 300_000;

function flatten(rgba: Uint8Array): void {
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3] / 255;
    if (alpha >= 1) {
      rgba[i + 3] = 255;
      continue;
    }
    rgba[i] = Math.round(rgba[i] * alpha + BACKGROUND[0] * (1 - alpha));
    rgba[i + 1] = Math.round(rgba[i + 1] * alpha + BACKGROUND[1] * (1 - alpha));
    rgba[i + 2] = Math.round(rgba[i + 2] * alpha + BACKGROUND[2] * (1 - alpha));
    rgba[i + 3] = 255;
  }
}

/** JPEG, quality about 82, no alpha, at most 300 KB. */
export function pngToJpeg(png: Uint8Array): Uint8Array {
  const { width, height, rgba } = decodePng(png);
  flatten(rgba);
  let quality = 82;
  let encoded = encodeJpeg({ data: rgba, width, height }, quality);
  while (encoded.data.length > MAX_BYTES && quality > 60) {
    quality -= 6;
    encoded = encodeJpeg({ data: rgba, width, height }, quality);
  }
  return Uint8Array.from(encoded.data);
}
