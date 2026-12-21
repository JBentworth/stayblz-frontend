/** YouTube's missing-image frame is 120×90. Live streams often get that gray "…" still instead of a 404. */
export function isYoutubePlaceholderSize(width: number, height: number) {
  return width === 120 && height === 90;
}

/** True when a loaded YouTube thumb is the gray placeholder, not a real frame. */
export function isYoutubePlaceholderFrame(image: HTMLImageElement) {
  if (isYoutubePlaceholderSize(image.naturalWidth, image.naturalHeight)) return true;
  if (image.naturalWidth < 320 || image.naturalHeight < 180) return false;
  try {
    const canvas = document.createElement("canvas");
    const w = 24;
    const h = 14;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(image, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    let sum = 0;
    let sumSq = 0;
    let grayish = 0;
    const n = w * h;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sum += y;
      sumSq += y * y;
      if (Math.abs(r - g) < 18 && Math.abs(g - b) < 18 && y > 70 && y < 190) grayish += 1;
    }
    const mean = sum / n;
    const variance = sumSq / n - mean * mean;
    return grayish / n > 0.82 && variance < 420;
  } catch {
    return false;
  }
}
