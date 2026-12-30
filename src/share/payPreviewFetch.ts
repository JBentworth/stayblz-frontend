/**
 * Read-only pay preview lookup for link cards. Successful answers are reused
 * for a minute so a crawler HTML fetch and the card image do not each spend
 * the preview rate limit. A later 429 or timeout keeps the last good preview.
 */
import { isPayToken } from "./payOg";
import { parsePayPreview, type PayPreview } from "./payPreview";

const API = "https://api.stayblz-app.com";
const TTL_MS = 60_000;
const cache = new Map<string, { at: number; preview: PayPreview }>();

export function resetPayPreviewCache(): void {
  cache.clear();
}

export async function loadPayPreview(token: string): Promise<PayPreview | null> {
  if (!isPayToken(token)) return null;
  const cached = cache.get(token);
  if (cached && Date.now() - cached.at < TTL_MS) return cached.preview;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${API}/api/pay/${encodeURIComponent(token)}/preview`, {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) return cached?.preview ?? null;
    const preview = parsePayPreview(await response.json());
    if (!preview.barnName) return cached?.preview ?? null;
    cache.set(token, { at: Date.now(), preview });
    return preview;
  } catch {
    return cached?.preview ?? null;
  } finally {
    clearTimeout(timer);
  }
}
