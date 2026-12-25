import { DEFAULT_SHARE_IMAGE, type ShareMeta } from "../share/ogDocument";

/** One workout clip. The list endpoints return this shape. */
export type Workout = {
  id: string;
  title: string;
  description: string;
  posterUrl: string;
  youtubeId: string;
  sourceName: string;
  sourceUrl: string;
  track: string;
  breed: string;
  date: string;
  time: string | null;
  gate: string | null;
  trainer: string | null;
  sire: string | null;
  dam: string | null;
  horseId: string | null;
  horseName: string;
  /** races, sales, shows, workouts, or handicapping, when the clip or its row says so. */
  category: string;
  ownerId: string | null;
  following: boolean;
  /** The signed-in owner still has to confirm this clip is their horse. Never verified. */
  suggested: boolean;
  verified: false;
  /** Unclaimed workout-horse stub. Present only when the clip is indexed. */
  indexHorseId?: string | null;
  playback?: { kind: "youtube" | "file" | "link"; embedUrl?: string; mediaPath?: string; posterPath?: string; url?: string };
};

export type WorkoutRow = { id: string; title: string; workouts: Workout[] };

/** "Video: Los Alamitos" is the track's own credit line. Say the source once. */
export function sourceCredit(name: string) {
  const clean = name.replace(/^video:\s*/i, "").trim();
  return clean ? `Source: ${clean}` : "";
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** A YouTube id from a video id, an embed or watch URL, or a ytimg poster URL. */
export function youtubeIdFrom(input: { videoId?: string; youtubeId?: string; embedUrl?: string; url?: string; posterUrl?: string }) {
  for (const raw of [input.videoId, input.youtubeId]) {
    const id = raw?.trim() ?? "";
    if (YOUTUBE_ID.test(id)) return id;
  }
  for (const raw of [input.embedUrl, input.url, input.posterUrl]) {
    const id = youtubeIdInUrl(raw);
    if (id) return id;
  }
  return "";
}

function youtubeIdInUrl(raw?: string) {
  const value = raw?.trim() ?? "";
  if (!value) return "";
  const marked = value.match(/(?:v=|vi\/|embed\/|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/);
  if (marked) return marked[1];
  try {
    const url = new URL(value, "https://stayblz-app.com");
    const query = url.searchParams.get("v");
    if (query && YOUTUBE_ID.test(query)) return query;
  } catch {
    /* Not a URL. */
  }
  return "";
}

/** hqdefault is always generated. maxresdefault is optional and 404s for some uploads. */
export function youtubeThumbnailUrls(id: string) {
  return {
    hq: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    maxres: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
  };
}

/** Los Alamitos poster first, otherwise the YouTube hqdefault thumbnail. */
export function clipPosterSources(input: { posterUrl?: string; posterPath?: string; youtubeId?: string; embedUrl?: string; url?: string }) {
  const id = youtubeIdFrom(input);
  const own = [input.posterUrl, input.posterPath].filter((value): value is string => !!value && !/i\.ytimg\.com|img\.youtube\.com/i.test(value));
  const thumbs = id ? [youtubeThumbnailUrls(id).hq] : [];
  return [...new Set([...own, ...thumbs])];
}

function tidy(value?: string) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function isUnnamed(value: string) {
  return /^unnamed work$/i.test(value);
}

function hipMatch(title: string) {
  return title.match(/\bhip\s*#?\s*(\d+)\b/i) || title.match(/\bH(\d{2,4})\b/);
}

/** Horse name, else Hip n · sale, else the video title, else "<source> under tack". Never "Unnamed work". */
export function clipTitle(workout: { horseName?: string; title?: string; sourceName?: string }) {
  const horse = tidy(workout.horseName);
  if (horse && !isUnnamed(horse)) return horse;
  const title = tidy(workout.title);
  const hip = hipMatch(title);
  if (hip?.index !== undefined) {
    const rest = tidy(`${title.slice(0, hip.index)} ${title.slice(hip.index + hip[0].length)}`)
      .replace(/\b(under\s+tack|youtube|workout|breeze)\b/gi, " ")
      .replace(/\s+[|•–—]+\s+/g, " ");
    const sale = tidy(rest) || tidy(workout.sourceName).replace(/^video:\s*/i, "");
    return sale ? `Hip ${hip[1]} · ${sale}` : `Hip ${hip[1]}`;
  }
  if (title && !isUnnamed(title)) return title;
  const source = tidy(workout.sourceName).replace(/^video:\s*/i, "");
  return source ? `${source} under tack` : "Under tack";
}

export function clipHorseName(workout: { horseName?: string; title?: string; sourceName?: string }) {
  return clipTitle(workout);
}

export type TvHorse = { id: string; name: string; clipCount: number; latest: string; posterUrl: string; sire?: string; dam?: string; damSire?: string };

export function parseTvHorse(raw: unknown): TvHorse | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : typeof row.horseId === "string" ? row.horseId : "";
  if (!id) return null;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const count = row.clipCount ?? row.clip_count;
  return {
    id,
    name: text(row.name) || text(row.horse_name) || "Horse",
    clipCount: typeof count === "number" ? count : Number(count) || 0,
    latest: text(row.latest) || text(row.latestDate) || text(row.latest_date),
    posterUrl: text(row.posterUrl) || text(row.poster) || text(row.poster_url),
    sire: text(row.sire) || text(row.sireName),
    dam: text(row.dam) || text(row.damName),
    damSire: text(row.damSire) || text(row.dam_sire) || text(row.broodmareSire) || text(row.damsire),
  };
}

export function isYoutubeId(id: string) {
  return YOUTUBE_ID.test(id);
}

/** The standard YouTube player. Nothing from Stayblz is drawn on top of it. */
export function youtubeEmbedUrl(id: string) {
  return `https://www.youtube.com/embed/${id}?playsinline=1&rel=0`;
}

export function workoutPageUrl(id: string) {
  return `https://stayblz-app.com/tv/workouts/${encodeURIComponent(id)}`;
}

function clip(value: string, max: number) {
  const plain = value.replace(/\s+/g, " ").trim();
  if (plain.length <= max) return plain;
  return `${plain.slice(0, max - 1).replace(/[\s,.;:!?-]+$/, "")}…`;
}

/**
 * Facebook reads this page's first HTML. The image is the poster and the
 * description is the workout text. A missing poster falls back to the site card.
 */
export function workoutPreviewMeta(
  workout: Pick<Workout, "title" | "description" | "posterUrl" | "horseName"> | null,
  pageUrl: string,
): ShareMeta {
  const url = pageUrl.startsWith("https://") ? pageUrl.split("?")[0] : workoutPageUrl("workout");
  if (!workout) {
    return {
      title: "Stayblz TV",
      description: "Workout videos from the track.",
      url,
      image: DEFAULT_SHARE_IMAGE,
      imageAlt: "Stayblz",
    };
  }
  const poster = workout.posterUrl.startsWith("https://") ? workout.posterUrl : DEFAULT_SHARE_IMAGE;
  return {
    title: clip(workout.horseName || workout.title || "Workout", 70),
    description: clip(workout.description || workout.title, 200),
    url,
    image: poster,
    imageAlt: clip(`${workout.horseName || "Workout"} on Stayblz`, 120),
    imageWidth: 1280,
    imageHeight: 720,
  };
}

export function parseWorkout(raw: unknown): Workout | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : "";
  const youtubeRaw = typeof row.youtubeId === "string" ? row.youtubeId : "";
  const youtubeId = isYoutubeId(youtubeRaw) ? youtubeRaw : "";
  const playbackRaw = row.playback && typeof row.playback === "object" ? row.playback as Record<string, unknown> : null;
  const kind = playbackRaw?.kind === "file" || playbackRaw?.kind === "link" || playbackRaw?.kind === "youtube" ? playbackRaw.kind : youtubeId ? "youtube" : "file";
  if (!id) return null;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    id,
    title: text(row.title),
    description: text(row.description),
    posterUrl: text(row.posterUrl),
    youtubeId,
    sourceName: text(row.sourceName),
    sourceUrl: text(row.sourceUrl),
    track: text(row.track),
    breed: text(row.breed),
    date: text(row.date),
    time: text(row.time) || null,
    gate: text(row.gate) || null,
    trainer: text(row.trainer) || null,
    sire: text(row.sire) || null,
    dam: text(row.dam) || null,
    horseId: text(row.horseId) || text(row.horse_id) || text(row.matchedHorseId) || null,
    horseName: text(row.horseName) || text(row.horse_name),
    category: text(row.category).toLowerCase(),
    ownerId: text(row.ownerId) || null,
    following: row.following === true,
    suggested: row.suggested === true,
    verified: false,
    indexHorseId: text(row.indexHorseId) || text(row.workoutIndexHorseId) || null,
    playback: {
      kind,
      embedUrl: typeof playbackRaw?.embedUrl === "string" ? playbackRaw.embedUrl : undefined,
      mediaPath: typeof playbackRaw?.mediaPath === "string" ? playbackRaw.mediaPath : undefined,
      posterPath: typeof playbackRaw?.posterPath === "string" ? playbackRaw.posterPath : undefined,
      url: typeof playbackRaw?.url === "string" ? playbackRaw.url : undefined,
    },
  };
}
