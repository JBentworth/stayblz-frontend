import { isCanadianTrack } from "../components/stayblz-data/usRacing";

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

/** True when two race/track names name the same course. Empty names never match. */
export function tracksMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = canonicalTrack(a ?? "");
  const right = canonicalTrack(b ?? "");
  return !!left && left === right;
}

/** Combined live-channel labels such as "Aqueduct · Belmont · Saratoga" or "Woodbine · Mohawk". */
const TRACK_LABEL_SPLIT = /\s*[·•|,/]\s*/;

/** Split a live-channel label into the tracks it covers. A single name stays one part. */
export function splitTrackLabel(label: string | null | undefined): string[] {
  const text = (label ?? "").trim();
  if (!text) return [];
  const parts = text.split(TRACK_LABEL_SPLIT).map((part) => part.trim()).filter(Boolean);
  return parts.length ? parts : [text];
}

/**
 * A combined-label part such as "Mohawk" may name a longer course ("Woodbine Mohawk Park").
 * Single-track matching stays exact, so Woodbine still does not match Woodbine Mohawk Park.
 */
function partMatchesName(part: string, name: string | null | undefined): boolean {
  if (tracksMatch(part, name)) return true;
  const left = canonicalTrack(part);
  const right = canonicalTrack(name ?? "");
  if (!left || !right || left.length < 4) return false;
  return right.split(" ").includes(left);
}

/**
 * True when a meeting or query names a track covered by a live-channel label.
 * Combined labels match any of their parts; identical combined labels still match as a whole.
 */
export function trackLabelMatches(label: string | null | undefined, name: string | null | undefined): boolean {
  if (tracksMatch(label, name)) return true;
  const left = splitTrackLabel(label);
  const right = splitTrackLabel(name);
  if (left.length <= 1 && right.length <= 1) return false;
  return left.some((a) => right.some((b) => partMatchesName(a, b) || partMatchesName(b, a)));
}

function titleNamesTrack(title: string, track: string | null | undefined): boolean {
  const name = canonicalTrack(track ?? "");
  if (!name) return false;
  return ` ${normalizeTrack(title)} `.includes(` ${name} `);
}

function titleNamesMeeting(title: string, meeting: MeetingLike, label: string): boolean {
  const slug = (meeting.slug ?? "").replace(/-/g, " ");
  if (titleNamesTrack(title, meeting.track) || titleNamesTrack(title, slug)) return true;
  const heading = ` ${normalizeTrack(title)} `;
  return splitTrackLabel(label).some((part) => {
    const name = canonicalTrack(part);
    if (!name || !heading.includes(` ${name} `)) return false;
    return partMatchesName(part, meeting.track) || partMatchesName(part, slug);
  });
}

type MeetingLike = {
  track?: string | null;
  slug?: string | null;
  races: readonly unknown[];
};

function meetingMatchesLabel(meeting: MeetingLike, label: string): boolean {
  return trackLabelMatches(label, meeting.track) || trackLabelMatches(label, (meeting.slug ?? "").replace(/-/g, " "));
}

/**
 * Today's meeting for a live-channel label. Combined labels match any covered track.
 * When more than one covered track has a card, prefer a track named in the broadcast title,
 * otherwise keep the meeting with the most races.
 */
export function pickTodayMeeting<T extends MeetingLike>(
  meetings: readonly T[],
  label: string,
  title?: string | null,
): T | null {
  const hits = meetings.filter((row) => meetingMatchesLabel(row, label) && row.races.length > 0);
  if (!hits.length) return null;
  const heading = (title ?? "").trim();
  const named = heading ? hits.filter((row) => titleNamesMeeting(heading, row, label)) : [];
  const pool = named.length ? named : hits;
  return [...pool].sort((a, b) => b.races.length - a.races.length)[0] ?? null;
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
  const liveRows = Array.isArray(status.live)
    ? status.live.map(asLiveTrack).filter((row): row is LiveBroadcast => !!row && !isCanadianTrack(null, row.track || row.name))
    : [];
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
  return broadcasts.find((row) => trackLabelMatches(name, row.track) || trackLabelMatches(name, row.name)) ?? null;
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
    const hit = sources.find((row) => trackLabelMatches(track, row.track) || trackLabelMatches(track, row.name));
    if (hit) return hit;
  }
  return sources[0] ?? null;
}

