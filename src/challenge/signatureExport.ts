/** Compact PNG export for drawn/typed e-sign pads. The API JSON body cap is 32 KB. */

export const SIGNATURE_EXPORT_MAX_WIDTH = 600;
export const SIGNATURE_EXPORT_MAX_HEIGHT = 200;
export const SIGNATURE_EXPORT_MAX_SCALE = 1.5;
/** Leave room in the 32 KB JSON body for the rest of the e-sign fields. */
export const SIGNATURE_PNG_MAX_CHARS = 24_000;
export const SIGNATURE_JSON_BODY_LIMIT = 32 * 1024;

export function signatureExportSize(
  sourceWidth: number,
  sourceHeight: number,
  cssWidth: number,
  cssHeight: number,
): { width: number; height: number } {
  const srcW = Math.max(1, Math.floor(sourceWidth) || 1);
  const srcH = Math.max(1, Math.floor(sourceHeight) || 1);
  const cssW = Math.max(1, cssWidth || srcW);
  const cssH = Math.max(1, cssHeight || srcH);
  const maxW = Math.min(SIGNATURE_EXPORT_MAX_WIDTH, Math.max(1, Math.round(cssW * SIGNATURE_EXPORT_MAX_SCALE)), srcW);
  const maxH = Math.min(SIGNATURE_EXPORT_MAX_HEIGHT, Math.max(1, Math.round(cssH * SIGNATURE_EXPORT_MAX_SCALE)), srcH);
  const fit = Math.min(1, maxW / srcW, maxH / srcH);
  return {
    width: Math.max(1, Math.round(srcW * fit)),
    height: Math.max(1, Math.round(srcH * fit)),
  };
}

function paintExport(source: HTMLCanvasElement, width: number, height: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL("image/png");
}

/** Downscale a high-DPR pad to a compact PNG data URL that fits the 32 KB JSON cap. */
export function exportDrawnSignaturePng(source: HTMLCanvasElement): string | null {
  if (typeof document === "undefined") return null;
  const rect = source.getBoundingClientRect();
  let { width, height } = signatureExportSize(source.width, source.height, rect.width, rect.height);
  let url = paintExport(source, width, height);
  if (!url.startsWith("data:image/png")) return null;
  while (url.length > SIGNATURE_PNG_MAX_CHARS && (width > 240 || height > 80)) {
    width = Math.max(1, Math.round(width * 0.85));
    height = Math.max(1, Math.round(height * 0.85));
    url = paintExport(source, width, height);
  }
  return url.startsWith("data:image/png") ? url : null;
}
