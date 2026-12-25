/** Client-side photo prep for Stayblz AI chat and Live Camera. */

export const ASSISTANT_IMAGE_MAX_SIDE = 1280;
export const ASSISTANT_IMAGE_QUALITY = 0.82;

export type AssistantImageAttachment = {
  type: "image";
  dataUrl: string;
  name: string;
};

function loadFileImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That photo couldn't be opened."));
    };
    image.src = url;
  });
}

function jpegName(name: string) {
  const base = name.replace(/\.[^.]+$/, "").trim() || "photo";
  return `${base}.jpg`;
}

/** Resize to max ~1280px and encode JPEG quality 0.82 as a data URL. */
export function compressCanvas(source: CanvasImageSource, width: number, height: number, name: string): AssistantImageAttachment {
  const scale = Math.min(1, ASSISTANT_IMAGE_MAX_SIDE / Math.max(width, height, 1));
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("That photo couldn't be prepared.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(source, 0, 0, outW, outH);
  return {
    type: "image",
    dataUrl: canvas.toDataURL("image/jpeg", ASSISTANT_IMAGE_QUALITY),
    name: jpegName(name),
  };
}

export async function compressImageFile(file: File): Promise<AssistantImageAttachment> {
  const image = await loadFileImage(file);
  return compressCanvas(image, image.naturalWidth || image.width, image.naturalHeight || image.height, file.name || "photo.jpg");
}

export function captureVideoFrame(video: HTMLVideoElement, name = "live-camera.jpg"): AssistantImageAttachment | null {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) return null;
  return compressCanvas(video, width, height, name);
}

export function isImageAttachment(value: unknown): value is AssistantImageAttachment {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return row.type === "image" && typeof row.dataUrl === "string" && row.dataUrl.startsWith("data:image/") && typeof row.name === "string";
}
