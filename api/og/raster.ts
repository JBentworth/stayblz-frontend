/** PNG encode/decode and a small blur, for the share-card background. Pure bytes. No DOM. */

import { unzlibSync, zlibSync } from "fflate";

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** 8-bit RGBA PNG. Filter None, fast deflate. The plate is small, so this stays cheap. */
export function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [signature, chunk("IHDR", ihdr), chunk("IDAT", zlibSync(raw, { level: 1 })), chunk("IEND", new Uint8Array(0))];
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const png = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilter(data: Uint8Array, width: number, height: number, channels: number): Uint8Array {
  const stride = width * channels;
  const rows = new Uint8Array(height * stride);
  let i = 0;
  for (let y = 0; y < height; y++) {
    const filter = data[i++];
    const row = y * stride;
    const prev = y > 0 ? row - stride : -1;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? rows[row + x - channels] : 0;
      const up = prev >= 0 ? rows[prev + x] : 0;
      const ul = prev >= 0 && x >= channels ? rows[prev + x - channels] : 0;
      const raw = data[i++];
      let value = raw;
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) value += paeth(left, up, ul);
      else if (filter !== 0) throw new Error("png filter");
      rows[row + x] = value & 255;
    }
  }
  if (channels === 4) return rows;
  const rgba = new Uint8Array(width * height * 4);
  for (let p = 0, q = 0; p < rows.length; p += 3, q += 4) {
    rgba[q] = rows[p];
    rgba[q + 1] = rows[p + 1];
    rgba[q + 2] = rows[p + 2];
    rgba[q + 3] = 255;
  }
  return rgba;
}

/** 8-bit RGB or RGBA, no interlacing. Enough for the PNG this renderer just drew. */
export function decodePng(bytes: Uint8Array): { width: number; height: number; rgba: Uint8Array } {
  if (bytes.length < 8 || bytes[0] !== 137 || bytes[1] !== 80) throw new Error("png");
  let offset = 8;
  let width = 0;
  let height = 0;
  let bit = 0;
  let color = 0;
  let interlace = 0;
  const idat: Uint8Array[] = [];
  while (offset + 8 <= bytes.length) {
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0);
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    const start = offset + 8;
    const data = bytes.subarray(start, start + length);
    if (type === "IHDR") {
      const view = new DataView(data.buffer, data.byteOffset, 13);
      width = view.getUint32(0);
      height = view.getUint32(4);
      bit = data[8];
      color = data[9];
      interlace = data[12];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    offset = start + length + 4;
  }
  if (!width || !height || bit !== 8 || interlace !== 0 || (color !== 6 && color !== 2)) throw new Error("png format");
  const channels = color === 6 ? 4 : 3;
  const total = idat.reduce((sum, part) => sum + part.length, 0);
  const packed = new Uint8Array(total);
  let at = 0;
  for (const part of idat) {
    packed.set(part, at);
    at += part.length;
  }
  const inflated = unzlibSync(packed);
  if (inflated.length < height * (width * channels + 1)) throw new Error("png data");
  return { width, height, rgba: unfilter(inflated, width, height, channels) };
}

function boxBlur(src: Uint8Array, width: number, height: number, radius: number): void {
  const dst = new Uint8Array(src.length);
  const win = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let k = -radius; k <= radius; k++) {
      const x = Math.min(width - 1, Math.max(0, k));
      const i = row + x * 4;
      r += src[i];
      g += src[i + 1];
      b += src[i + 2];
    }
    for (let x = 0; x < width; x++) {
      const i = row + x * 4;
      dst[i] = Math.round(r / win);
      dst[i + 1] = Math.round(g / win);
      dst[i + 2] = Math.round(b / win);
      dst[i + 3] = 255;
      const remove = row + Math.min(width - 1, Math.max(0, x - radius)) * 4;
      const add = row + Math.min(width - 1, Math.max(0, x + radius + 1)) * 4;
      r += src[add] - src[remove];
      g += src[add + 1] - src[remove + 1];
      b += src[add + 2] - src[remove + 2];
    }
  }
  for (let x = 0; x < width; x++) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let k = -radius; k <= radius; k++) {
      const y = Math.min(height - 1, Math.max(0, k));
      const i = (y * width + x) * 4;
      r += dst[i];
      g += dst[i + 1];
      b += dst[i + 2];
    }
    for (let y = 0; y < height; y++) {
      const i = (y * width + x) * 4;
      src[i] = Math.round(r / win);
      src[i + 1] = Math.round(g / win);
      src[i + 2] = Math.round(b / win);
      src[i + 3] = 255;
      const y0 = Math.min(height - 1, Math.max(0, y - radius));
      const y1 = Math.min(height - 1, Math.max(0, y + radius + 1));
      const remove = (y0 * width + x) * 4;
      const add = (y1 * width + x) * 4;
      r += dst[add] - dst[remove];
      g += dst[add + 1] - dst[remove + 1];
      b += dst[add + 2] - dst[remove + 2];
    }
  }
}

/** Cover-crop and area-average down to the plate. The averaging is the first part of the blur. */
export function coverDownscale(src: Uint8Array, sw: number, sh: number, dw: number, dh: number): Uint8Array {
  const scale = Math.max(dw / sw, dh / sh);
  const cropW = dw / scale;
  const cropH = dh / scale;
  const originX = (sw - cropW) / 2;
  const originY = (sh - cropH) / 2;
  const out = new Uint8Array(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const sy0 = originY + (y * cropH) / dh;
    const sy1 = originY + ((y + 1) * cropH) / dh;
    const iy0 = Math.max(0, Math.floor(sy0));
    const iy1 = Math.min(sh, Math.max(iy0 + 1, Math.ceil(sy1)));
    for (let x = 0; x < dw; x++) {
      const sx0 = originX + (x * cropW) / dw;
      const sx1 = originX + ((x + 1) * cropW) / dw;
      const ix0 = Math.max(0, Math.floor(sx0));
      const ix1 = Math.min(sw, Math.max(ix0 + 1, Math.ceil(sx1)));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let yy = iy0; yy < iy1; yy++) {
        const row = yy * sw * 4;
        for (let xx = ix0; xx < ix1; xx++) {
          const i = row + xx * 4;
          r += src[i];
          g += src[i + 1];
          b += src[i + 2];
          n++;
        }
      }
      const o = (y * dw + x) * 4;
      const div = n || 1;
      out[o] = Math.round(r / div);
      out[o + 1] = Math.round(g / div);
      out[o + 2] = Math.round(b / div);
      out[o + 3] = 255;
    }
  }
  return out;
}

/** Two box passes, then pulled toward black so the sharp flyer stays in front. */
export function blurAndDarken(rgba: Uint8Array, width: number, height: number): void {
  boxBlur(rgba, width, height, 9);
  boxBlur(rgba, width, height, 9);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = Math.min(255, Math.round(rgba[i] * 0.58 + 8));
    rgba[i + 1] = Math.min(255, Math.round(rgba[i + 1] * 0.5 + 4));
    rgba[i + 2] = Math.min(255, Math.round(rgba[i + 2] * 0.42 + 2));
    rgba[i + 3] = 255;
  }
}

/** Pixel size of a PNG or JPEG, or null when the file is something else. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const size = (bytes[offset + 2] << 8) + bytes[offset + 3];
    if (size < 2 || offset + 2 + size > bytes.length) break;
    const startOfFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (startOfFrame) {
      return {
        height: (bytes[offset + 5] << 8) + bytes[offset + 6],
        width: (bytes[offset + 7] << 8) + bytes[offset + 8],
      };
    }
    offset += 2 + size;
  }
  return null;
}

export function dataUrl(bytes: Uint8Array, type: string): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
  }
  return `data:${type};base64,${btoa(binary)}`;
}
