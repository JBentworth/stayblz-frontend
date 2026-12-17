/** A STAYBLZ TV channel that covers this track. Null when TV has no feed for it. */
export type TrackTv = { channelId: string; name: string };

const CHANNEL = /^UC[A-Za-z0-9_-]{22}$/;

export function trackTv(value: unknown): TrackTv | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const channelId = typeof row.channelId === "string" ? row.channelId : "";
  const name = typeof row.name === "string" ? row.name.trim() : "";
  if (!CHANNEL.test(channelId) || !name) return null;
  return { channelId, name };
}

export function officialStream(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Replays for this channel, or the live player when that channel is on now. */
export function tvHref(channelId: string, live: boolean) {
  if (live) return `/tv?live=${encodeURIComponent(channelId)}`;
  return `/tv?tab=replays&yt=${encodeURIComponent(channelId)}`;
}

export function liveChannelIds(body: unknown): Set<string> {
  const next = new Set<string>();
  if (!body || typeof body !== "object") return next;
  const rows = (body as { live?: unknown }).live;
  if (!Array.isArray(rows)) return next;
  for (const row of rows) {
    const id = row && typeof row === "object" ? (row as { channelId?: unknown }).channelId : "";
    if (typeof id === "string" && CHANNEL.test(id)) next.add(id);
  }
  return next;
}
