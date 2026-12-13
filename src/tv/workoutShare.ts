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

export function clipHorseName(workout: { horseName?: string }) {
  const name = workout.horseName?.trim();
  return name || "Unnamed work";
}

export type TvHorse = { id: string; name: string; clipCount: number; latest: string; posterUrl: string };

export function parseTvHorse(raw: unknown): TvHorse | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : typeof row.horseId === "string" ? row.horseId : "";
  if (!id) return null;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const count = row.clipCount ?? row.clip_count;
  return {
    id,
    name: text(row.name) || text(row.horse_name) || "Unnamed work",
    clipCount: typeof count === "number" ? count : Number(count) || 0,
    latest: text(row.latest) || text(row.latestDate) || text(row.latest_date),
    posterUrl: text(row.posterUrl) || text(row.poster) || text(row.poster_url),
  };
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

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
