const FEATURED = "featured";

export type LiveBroadcast = {
  id: string;
  track: string | null;
  name: string;
  title: string;
  videoId?: string;
};

type TvStatusLite = {
  state?: unknown;
  title?: unknown;
  featured?: unknown;
  live?: unknown;
};

/** Venue words that can follow a track name without changing which track it is. */
const GENERIC = new Set([
  "the",
  "race",
  "course",
  "racecourse",
  "racetrack",
  "track",
  "park",
  "club",
  "thoroughbred",
  "thoroughbreds",
  "quarter",
  "horse",
  "horses",
  "qh",
  "tb",
  "harness",
  "racing",
  "races",
]);

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Lowercase track text with punctuation, accents, and parentheticals removed. */
export function normalizeTrack(name: string): string {
  return name
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Canonical track name: "Los Alamitos Race Course" and "Los Alamitos QH" both become "los alamitos".
 * Distinctive words such as Downs, Meadows, and Mohawk stay, so Woodbine does not match Woodbine Mohawk Park.
 */
export function canonicalTrack(name: string): string {
  const words = normalizeTrack(name).split(" ").filter(Boolean);
  while (words[0] === "the") words.shift();
  while (words.length > 1 && GENERIC.has(words[words.length - 1]!)) words.pop();
  return words.join(" ");
}

/**
 * A live channel can name several tracks in one label, such as
 * "Aqueduct · Belmont · Saratoga". Split on the separators those labels use.
 */
export function trackLabelParts(label: string | null | undefined): string[] {
  const text = (label ?? "").trim();
  if (!text) return [];
  const parts = text
    .split(/\s*(?:[·•|,/&]|\band\b)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [text];
}

function sameCanonicalTrack(a: string, b: string): boolean {
  const left = canonicalTrack(a);
  const right = canonicalTrack(b);
  return !!left && left === right;
}

/** True when two race/track names name the same course. Empty names never match. */
export function tracksMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = (a ?? "").trim();
  const right = (b ?? "").trim();
  if (!left || !right) return false;
  if (sameCanonicalTrack(left, right)) return true;
  const leftParts = trackLabelParts(left);
  const rightParts = trackLabelParts(right);
  if (leftParts.length <= 1 && rightParts.length <= 1) return false;
  return leftParts.some((leftPart) => rightParts.some((rightPart) => sameCanonicalTrack(leftPart, rightPart)));
}

function asLiveTrack(raw: unknown): LiveBroadcast | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = text(row.channelId);
  if (!id) return null;
  const name = text(row.channelName) || text(row.track) || "Live track";
  const track = text(row.track) || null;
  const videoId = text(row.videoId) || undefined;
  return { id, track, name, title: text(row.title) || name, videoId };
}

/** Live broadcasts from GET /api/tv/status. Missing or malformed rows are left out. */
export function broadcastsFromStatus(body: unknown): LiveBroadcast[] {
  if (!body || typeof body !== "object") return [];
  const status = body as TvStatusLite;
  const liveRows = Array.isArray(status.live) ? status.live.map(asLiveTrack).filter((row): row is LiveBroadcast => !!row) : [];
  const featuredOn = status.featured === true || (status.state === "live" && status.featured !== false && liveRows.length === 0);
  const out: LiveBroadcast[] = [];
  if (featuredOn) {
    out.push({
      id: FEATURED,
      track: null,
      name: "Stayblz TV",
      title: text(status.title) || "Live broadcast",
    });
  }
  out.push(...liveRows);
  return out;
}

/** The live broadcast for a race or meeting track, or null when that track is not on air. */
export function matchLiveBroadcast(track: string | null | undefined, broadcasts: readonly LiveBroadcast[]): LiveBroadcast | null {
  const name = (track ?? "").trim();
  if (!name) return null;
  return broadcasts.find((row) => tracksMatch(name, row.track) || tracksMatch(name, row.name)) ?? null;
}

/** Address that opens Stayblz TV on this live broadcast. */
export function liveTvHref(broadcast: LiveBroadcast): string {
  const params = new URLSearchParams();
  params.set("live", broadcast.id);
  if (broadcast.id !== FEATURED) params.set("stream", broadcast.id);
  const track = (broadcast.track || broadcast.name).trim();
  if (track && broadcast.id !== FEATURED) params.set("track", track);
  return `/tv?${params.toString()}`;
}

/** Current race if one posted in the last 20 minutes, otherwise the next race by post time, otherwise the last race. */
export function defaultRaceNumber(
  races: { number: number | null; startTime: string | null }[],
  now = Date.now(),
): number | null {
  const timed = races
    .filter((race) => race.number != null && race.startTime)
    .map((race) => ({ number: race.number as number, at: Date.parse(race.startTime as string) }))
    .filter((race) => Number.isFinite(race.at))
    .sort((a, b) => a.at - b.at);
  if (!timed.length) return races.find((race) => race.number != null)?.number ?? null;
  const current = [...timed].reverse().find((race) => race.at <= now && now - race.at <= 20 * 60_000);
  if (current) return current.number;
  const next = timed.find((race) => race.at >= now);
  return (next ?? timed[timed.length - 1]!).number;
}

/** Pick the live source named by ?live=, ?stream=, or ?track=. Unknown values fall back to the first source. */
export function pickLiveSource<T extends { id: string; track: string | null; name: string; videoId?: string }>(
  sources: readonly T[],
  query: { live?: string | null; stream?: string | null; track?: string | null },
): T | null {
  const live = (query.live ?? "").trim();
  if (live) {
    const hit = sources.find((row) => row.id === live);
    if (hit) return hit;
  }
  const stream = (query.stream ?? "").trim();
  if (stream) {
    const hit = sources.find((row) => row.id === stream || row.videoId === stream);
    if (hit) return hit;
  }
  const track = (query.track ?? "").trim();
  if (track) {
    const hit = sources.find((row) => tracksMatch(track, row.track) || tracksMatch(track, row.name));
    if (hit) return hit;
  }
  return sources[0] ?? null;
}

