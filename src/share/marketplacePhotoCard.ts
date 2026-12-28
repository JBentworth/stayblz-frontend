/**
 * Client-side 1200×1200 Stayblz photo card for Facebook Groups.
 * Draws the listing photo when the browser can read it; otherwise a slate fallback.
 */
import { BREEDS, labelOf } from "../components/marketplace/options";
import { foaledYearOf, pedigreeLine, type MarketplaceShareListing } from "./marketplaceShare";

export const PHOTO_CARD_SIZE = 1200;

export type PhotoCardResult = {
  blob: Blob;
  dataUrl: string;
  usedPhoto: boolean;
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("photo"));
    image.src = url;
  });
}

function coverDraw(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  size: number,
) {
  const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length === maxLines - 1) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
    const last = lines[maxLines - 1];
    let trimmed = last;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) trimmed = trimmed.slice(0, -1);
    lines[maxLines - 1] = `${trimmed}…`;
  }
  return lines;
}

function paintFallback(ctx: CanvasRenderingContext2D, size: number, name: string) {
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, "#0b1324");
  gradient.addColorStop(0.55, "#152238");
  gradient.addColorStop(1, "#0f172a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
  ctx.beginPath();
  ctx.arc(size * 0.78, size * 0.22, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(226, 232, 240, 0.08)";
  ctx.beginPath();
  ctx.arc(size * 0.18, size * 0.7, 280, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(226, 232, 240, 0.88)";
  ctx.font = "600 92px Archivo, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText((name.trim().charAt(0) || "S").toUpperCase(), size / 2, size * 0.42);
}

export async function renderMarketplacePhotoCard(listing: MarketplaceShareListing): Promise<PhotoCardResult> {
  const size = PHOTO_CARD_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the photo card.");

  let usedPhoto = false;
  const photoUrl = listing.photoUrl?.trim() ?? "";
  if (photoUrl) {
    try {
      const image = await loadImage(photoUrl);
      if (image.naturalWidth > 0 && image.naturalHeight > 0) {
        coverDraw(ctx, image, size);
        usedPhoto = true;
      }
    } catch {
      usedPhoto = false;
    }
  }
  if (!usedPhoto) paintFallback(ctx, size, listing.name);

  const overlay = ctx.createLinearGradient(0, size * 0.42, 0, size);
  overlay.addColorStop(0, "rgba(8, 12, 22, 0)");
  overlay.addColorStop(0.45, "rgba(8, 12, 22, 0.42)");
  overlay.addColorStop(1, "rgba(8, 12, 22, 0.88)");
  ctx.fillStyle = overlay;
  ctx.fillRect(0, size * 0.42, size, size * 0.58);

  ctx.fillStyle = "rgba(15, 23, 42, 0.42)";
  ctx.fillRect(48, size - 430, size - 96, 318);
  ctx.strokeStyle = "rgba(226, 232, 240, 0.18)";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, size - 430, size - 96, 318);

  const year = foaledYearOf(listing);
  const meta = [labelOf(BREEDS, listing.breed), year ? String(year) : "", listing.location.trim()].filter(Boolean).join("  ·  ");
  const pedigree = pedigreeLine(listing);

  ctx.textAlign = "left";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "650 64px Archivo, 'Segoe UI', sans-serif";
  const nameLines = wrapText(ctx, listing.name.trim() || "Stayblz listing", size - 160, 2);
  nameLines.forEach((line, index) => ctx.fillText(line, 80, size - 360 + index * 72));

  ctx.fillStyle = "rgba(226, 232, 240, 0.92)";
  ctx.font = "500 34px Archivo, 'Segoe UI', sans-serif";
  if (pedigree) ctx.fillText(pedigree, 80, size - 210);
  ctx.fillStyle = "rgba(203, 213, 225, 0.92)";
  ctx.font = "500 28px Archivo, 'Segoe UI', sans-serif";
  if (meta) ctx.fillText(meta, 80, size - 158);

  ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
  ctx.font = "650 22px Archivo, 'Segoe UI', sans-serif";
  ctx.letterSpacing = "0.18em";
  ctx.fillText("STAYBLZ  ·  stayblz-app.com", 80, size - 78);
  ctx.letterSpacing = "0";

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((next) => (next ? resolve(next) : reject(new Error("The photo card couldn't be saved."))), "image/png");
  });
  return { blob, dataUrl: canvas.toDataURL("image/png"), usedPhoto };
}

export function downloadPhotoCard(blob: Blob, name: string) {
  const safe = name.trim().replace(/[^\w.-]+/g, "-").replace(/^-|-$/g, "") || "stayblz-listing";
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safe}-stayblz.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
