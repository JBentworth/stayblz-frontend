import { API_BASE, api, apiRaw } from "../api";
import type { InventoryItem } from "../types";

/**
 * Stable horse photos (Inventory): one per horse, uploaded by the stable's owner or managers, seen by its members.
 * Backend: routes/memberStable.ts (POST /api/inventory/:id/photo, …/photo/remove, GET /api/inventory-photos/:id/:version).
 */
export const stablePhotoUrl = (horseId: string, version: string) => `${API_BASE}/api/inventory-photos/${horseId}/${version}`;

const LONG_EDGE = 1600;

/** Phone photos are often 5–12 MB: send a JPEG of at most 1600px on its long edge (the server takes up to 6 MB). */
export async function prepareStablePhoto(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPG, PNG or WebP photo.");
  if (file.size > 25 * 1024 * 1024) throw new Error("That photo is too large. Choose one under 25 MB.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("That photo couldn't be read. Try a JPG or PNG.");
  const scale = Math.min(1, LONG_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) throw new Error("That photo couldn't be prepared.");
  if (blob.size > 6 * 1024 * 1024) throw new Error("Photos can be up to 6 MB.");
  return blob;
}

export async function uploadStablePhoto(stableId: string, horseId: string, file: File): Promise<InventoryItem> {
  const body = await prepareStablePhoto(file);
  const response = await apiRaw(`/api/inventory/${horseId}/photo`, {
    method: "POST",
    headers: { "Content-Type": "image/jpeg", "X-Stayblz-Stable": stableId },
    body,
  });
  return ((await response.json()) as { item: InventoryItem }).item;
}

export async function removeStablePhoto(stableId: string, horseId: string): Promise<InventoryItem> {
  const r = await api.post<{ item: InventoryItem }>(`/api/inventory/${horseId}/photo/remove`, {}, { headers: { "X-Stayblz-Stable": stableId } });
  return r.item;
}
