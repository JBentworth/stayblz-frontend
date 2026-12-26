import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../../api";
import { community } from "../community/api";
import { useFeatures } from "../../features/flags";
import {
  clipPosterSources,
  clipTitle,
  sourceCredit,
  parseTvHorse,
  parseWorkout,
  youtubeEmbedUrl,
  type TvHorse,
  type Workout,
  type WorkoutRow,
} from "../../tv/workoutShare";
import { AlertBell, AlertHost } from "../../tv/tvAlerts";
import { TilePreview } from "./TilePreview";
import "./workout-rows.css";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

function PlayIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

type ShelfPane = "workouts" | "sales" | "shows";

const ROW_ORDER = ["your-horses", "yours", "workouts-of-the-day", "workouts", "today", "los-alamitos", "races", "sales", "shows", "handicapping"];

const ROW_TITLE: Record<string, string> = {
  "your-horses": "Your horses",
  yours: "Your horses",
  "workouts-of-the-day": "Workouts of the day",
  workouts: "Workouts of the day",
  today: "Workouts of the day",
  "los-alamitos": "Los Alamitos morning works",
  races: "Races",
  sales: "Sales under tack",
  shows: "Shows",
  handicapping: "Handicapping",
};

const CATEGORY_LABEL: Record<string, string> = {
  workouts: "Workouts",
  races: "Races",
  sales: "Sales",
  shows: "Shows",
  handicapping: "Handicapping",
};

function rowCategory(id: string) {
  const key = id.toLowerCase();
  if (key.includes("race")) return "races";
  if (key.includes("sale")) return "sales";
  if (key.includes("show")) return "shows";
  if (key.includes("handicap")) return "handicapping";
  if (key === "your-horses" || key === "yours") return "";
  return "workouts";
}

function clipsOf(item: Record<string, unknown>) {
  const raw = item.workouts ?? item.clips ?? item.videos;
  return Array.isArray(raw) ? raw : [];
}

function sortRows(rows: WorkoutRow[]) {
  return [...rows].sort((a, b) => {
    const ai = ROW_ORDER.indexOf(a.id);
    const bi = ROW_ORDER.indexOf(b.id);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
}

function readList(body: unknown): Workout[] {
  const raw = body && typeof body === "object" ? (body as { workouts?: unknown }).workouts : [];
  if (!Array.isArray(raw)) return [];
  return raw.map(parseWorkout).filter((item): item is Workout => !!item);
}

function readRows(body: unknown): WorkoutRow[] {
  const raw = body && typeof body === "object" ? (body as { rows?: unknown }).rows : [];
  if (!Array.isArray(raw)) return [];
  return sortRows(raw.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const item = row as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id : typeof item.category === "string" ? item.category : "";
    const category = rowCategory(id || (typeof item.category === "string" ? item.category : ""));
    const workouts = clipsOf(item).map(parseWorkout).filter((clip): clip is Workout => !!clip).map((clip) => (
      clip.category ? clip : { ...clip, category }
    ));
    if (!workouts.length || !id) return [];
    const title = typeof item.title === "string" && item.title.trim() ? item.title : ROW_TITLE[id] ?? "Clips";
    return [{ id, title, workouts }];
  }));
}

function paneOf(row: WorkoutRow): ShelfPane | "races" {
  const cat = rowCategory(row.id);
  if (cat === "sales") return "sales";
  if (cat === "shows") return "shows";
  if (cat === "races") return "races";
  return "workouts";
}

function packShelves(rows: WorkoutRow[]) {
  const kept: WorkoutRow[] = [];
  const more: Workout[] = [];
  for (const row of rows) {
    if (row.workouts.length >= 4) kept.push(row);
    else more.push(...row.workouts);
  }
  if (more.length) kept.push({ id: "more", title: "More to watch", workouts: more });
  return kept;
}

function ShelfEmpty({ pane }: { pane: ShelfPane }) {
  const copy = pane === "sales"
    ? { title: "No sale clips yet", detail: "When a sale is filmed, it will show up here.", next: "See the marketplace", href: "/marketplace", alert: "Alert me when a sale clip posts" }
    : pane === "shows"
      ? { title: "No show clips yet", detail: "Show videos will show up here.", next: "See workouts", href: "/tv?tab=workouts", alert: "Alert me when a show posts" }
      : { title: "No workout clips yet", detail: "Morning works will show up here.", next: "", href: "", alert: "Alert me when a workout posts" };
  return (
    <div className="wk-empty gx-glass">
      <span className="wk-empty-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 10l-.85 8.507a1.357 1.357 0 0 0 1.35 1.493h.146a2 2 0 0 0 1.857 -1.257l.994 -2.486a2 2 0 0 1 1.857 -1.257h1.292a2 2 0 0 1 1.857 1.257l.994 2.486a2 2 0 0 0 1.857 1.257h.146a1.37 1.37 0 0 0 1.364 -1.494l-.864 -9.506h-8c0 -3 -3 -5 -6 -5l-3 6l2 2l3 -2" /><path d="M22 14v-2a3 3 0 0 0 -3 -3" /></svg>
      </span>
      <h3>{copy.title}</h3>
      <p>{copy.detail}</p>
      <AlertBell kind="any" targetId={pane} label={pane}>{copy.alert}</AlertBell>
      {copy.href && <Link className="cm-btn" to={copy.href}>{copy.next}</Link>}
    </div>
  );
}

/** Shelves for one tab. Hidden when workoutVideos is off. */
export function WorkoutShelf({ pane = "workouts" }: { pane?: ShelfPane }) {
  const flags = useFeatures();
  const { workoutId = "" } = useParams();
  const [rows, setRows] = useState<WorkoutRow[] | null>(null);
  const [filtered, setFiltered] = useState<Workout[] | null>(null);
  const [tracks, setTracks] = useState<string[]>([]);
  const [track, setTrack] = useState("");
  const [breed, setBreed] = useState("");
  const [date, setDate] = useState("");
  const [horseId, setHorseId] = useState("");
  const [trackOpen, setTrackOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [open, setOpen] = useState<Workout | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!flags.workoutVideos) return;
    let live = true;
    api.get<unknown>("/api/tv/rows").then((body) => {
      if (!live) return;
      const next = readRows(body);
      setRows(next);
      const names = new Set<string>();
      for (const row of next) {
        for (const clip of row.workouts) if (clip.track) names.add(clip.track);
      }
      setTracks([...names].sort());
    }).catch((reason) => {
      if (!live) return;
      setRows([]);
      if (!(reason instanceof ApiError && (reason.status === 404 || reason.status === 401))) {
        setError(reason instanceof ApiError ? reason.message : "Workouts could not be loaded.");
      }
    });
    return () => { live = false; };
  }, [flags.workoutVideos]);

  useEffect(() => {
    if (!flags.workoutVideos || (!track && !breed && !date && !horseId)) {
      setFiltered(null);
      return;
    }
    const query = new URLSearchParams();
    if (track) query.set("track", track);
    if (breed) query.set("breed", breed);
    if (date) query.set("date", date);
    if (horseId) query.set("horseId", horseId);
    let live = true;
    api.get<unknown>(`/api/tv/workouts?${query}`).then((body) => {
      if (live) setFiltered(readList(body));
    }).catch(() => live && setFiltered([]));
    return () => { live = false; };
  }, [flags.workoutVideos, track, breed, date, horseId]);

  useEffect(() => {
    if (!workoutId || !rows) return;
    const found = rows.flatMap((row) => row.workouts).find((clip) => clip.id === workoutId);
    if (found) setOpen(found);
  }, [workoutId, rows]);

  if (!flags.workoutVideos) return null;

  const mine = rows?.filter((row) => pane === "workouts" ? paneOf(row) === "workouts" || paneOf(row) === "races" : paneOf(row) === pane) ?? [];
  const shelves = packShelves(mine);
  const shown = filtered ?? mine.flatMap((row) => row.workouts);
  const title = pane === "sales" ? "Sales clips" : pane === "shows" ? "Show clips" : "Workouts & clips";
  const bare = !!rows && !filtered && shelves.length === 0;
  return (
    <section className="wk" aria-labelledby="wk-title">
      <div className="wk-head">
        <p className="tvg-kicker">Stayblz TV</p>
        <h2 id="wk-title">{title}</h2>
      </div>
      {!bare && <div className="wk-filters" role="group" aria-label="Filter workouts">
        <button type="button" aria-pressed={date === todayISO()} onClick={() => { setDate(date === todayISO() ? "" : todayISO()); setDateOpen(false); }}>Today</button>
        <button type="button" aria-pressed={date === yesterdayISO()} onClick={() => { setDate(date === yesterdayISO() ? "" : yesterdayISO()); setDateOpen(false); }}>Yesterday</button>
        <button type="button" aria-pressed={dateOpen} onClick={() => setDateOpen((open) => !open)}>Date</button>
        <button type="button" aria-pressed={!!track || trackOpen} onClick={() => setTrackOpen((open) => !open)}>{track || "Track"}</button>
        <button type="button" aria-pressed={breed === "Quarter Horse"} onClick={() => setBreed(breed === "Quarter Horse" ? "" : "Quarter Horse")}>QH</button>
        <button type="button" aria-pressed={breed === "Thoroughbred"} onClick={() => setBreed(breed === "Thoroughbred" ? "" : "Thoroughbred")}>TB</button>
      </div>}
      {dateOpen && (
        <div className="wk-sheet" role="group" aria-label="Pick a date">
          {recentDates().map((day) => (
            <button key={day} type="button" aria-pressed={date === day} onClick={() => { setDate(day); setDateOpen(false); }}>{day.slice(5)}</button>
          ))}
        </div>
      )}
      {trackOpen && (
        <div className="wk-sheet" role="group" aria-label="Pick a track">
          <button type="button" aria-pressed={!track} onClick={() => { setTrack(""); setTrackOpen(false); }}>All tracks</button>
          {tracks.map((name) => (
            <button key={name} type="button" aria-pressed={track === name} onClick={() => { setTrack(name); setTrackOpen(false); }}>{name}</button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {rows && !filtered && shelves.length === 0 && !error && <ShelfEmpty pane={pane} />}
      {rows === null && !error && (
        <div className="wk-loading" role="status" aria-label="Loading clips">
          {Array.from({ length: 3 }, (_, index) => <span key={index} className="wk-skel" />)}
        </div>
      )}
      {filtered && !filtered.length && !error && (
        <div className="wk-empty gx-glass">
          <h3>Nothing matches those filters</h3>
          <p>Try another track, breed, or date.</p>
          <button type="button" className="cm-btn cm-btn-primary" onClick={() => { setTrack(""); setBreed(""); setDate(""); setHorseId(""); setTrackOpen(false); setDateOpen(false); }}>Reset filters</button>
        </div>
      )}
      {filtered && filtered.length > 0 && (
        <WorkoutRail title="Matching clips" workouts={filtered} onOpen={setOpen} />
      )}
      {!filtered && shelves.map((row) => <WorkoutRail key={row.id} title={row.title} workouts={row.workouts} onOpen={setOpen} compact={shown.length < 4} />)}
      {pane === "workouts" && <HorsesToWatch selected={horseId} onPick={setHorseId} />}
      {open && <WorkoutPlayer workout={open} queue={rows ? relatedClips(open, rows) : []} onClose={() => setOpen(null)} onChange={setOpen} />}
    </section>
  );
}

function WorkoutRail({ title, workouts, onOpen, compact = false }: { title: string; workouts: Workout[]; onOpen: (workout: Workout) => void; compact?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const wide = useWide();
  const [edges, setEdges] = useState({ start: false, end: true });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const sync = () => setEdges({ start: el.scrollLeft > 8, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 8 });
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    const onWheel = (event: WheelEvent) => {
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0;
      if (!horizontal || el.scrollWidth <= el.clientWidth) return;
      el.scrollLeft += horizontal;
      event.preventDefault();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("scroll", sync);
      el.removeEventListener("wheel", onWheel);
    };
  }, [workouts.length]);
  if (!workouts.length) return null;
  function nudge(direction: number) {
    const el = scroller.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * Math.max(180, el.clientWidth * 0.8), behavior: reduce ? "auto" : "smooth" });
  }
  return (
    <div className="wk-row">
      {title ? <h3>{title}</h3> : null}
      <div className="wk-rail-wrap">
        {wide && !compact && workouts.length > 1 && (
          <button type="button" className="wk-arrow" aria-label={`Previous ${title}`} disabled={!edges.start} onClick={() => nudge(-1)}>‹</button>
        )}
        <div className={`wk-rail${compact ? " is-grid" : ""}`} ref={scroller}>
        {workouts.map((workout) => (
          <article key={workout.id} className="wk-card">
            <TilePreview
              posterUrl={workout.posterUrl}
              posterPath={workout.playback?.posterPath}
              youtubeId={workout.youtubeId}
              embedUrl={workout.playback?.embedUrl}
              url={workout.playback?.kind === "link" ? workout.playback.url : workout.sourceUrl}
              mediaPath={workout.playback?.kind === "file" ? workout.playback.mediaPath : ""}
              title={clipTitle(workout)}
              detail={workout.track}
              duration={workout.time ? timeBadge(workout.time) : ""}
              label={`Play ${clipTitle(workout)}`}
              onPlay={() => onOpen(workout)}
            />
            <ClipName workout={workout} />
            <small>{[workout.track, workout.date].filter(Boolean).join(" · ")}{workout.gate ? ` · Gate ${workout.gate}` : ""}</small>
            {sourceCredit(workout.sourceName) && <small>{sourceCredit(workout.sourceName)}</small>}
          </article>
        ))}
        </div>
        {wide && !compact && workouts.length > 1 && (
          <button type="button" className="wk-arrow" aria-label={`Next ${title}`} disabled={!edges.end} onClick={() => nudge(1)}>›</button>
        )}
      </div>
    </div>
  );
}

function ClipName({ workout }: { workout: Workout }) {
  const race = workout.category === "races";
  const name = clipTitle(workout);
  return (
    <span className="wk-name">
      {!race && workout.indexHorseId ? <Link to={`/workout-horses/${workout.indexHorseId}`}>{name}</Link> : !race && workout.horseId ? <Link to={`/community/horses/${workout.horseId}`}>{name}</Link> : <strong>{name}</strong>}
      {!race && workout.suggested && workout.horseId && <span className="wk-chip">Suggested</span>}
    </span>
  );
}

function HorsesToWatch({ selected, onPick }: { selected: string; onPick: (id: string) => void }) {
  const flags = useFeatures();
  const [horses, setHorses] = useState<TvHorse[] | null>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!flags.workoutVideos) return;
    let live = true;
    api.get<unknown>("/api/tv/horses").then((body) => {
      const raw = body && typeof body === "object" ? (body as { horses?: unknown }).horses : [];
      if (live) setHorses(Array.isArray(raw) ? raw.map(parseTvHorse).filter((horse): horse is TvHorse => !!horse) : []);
    }).catch(() => live && setHorses([]));
    return () => { live = false; };
  }, [flags.workoutVideos]);
  if (!flags.workoutVideos || (horses && horses.length === 0)) return null;
  const shown = (horses ?? []).filter((horse) => horse.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <section className="wk-horses" aria-labelledby="wk-horses-title">
      <div className="wk-head">
        <h3 id="wk-horses-title">Horses to watch</h3>
      </div>
      <label className="wk-search">
        <span>Search horses</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Horse name" />
      </label>
      {horses === null && (
        <div className="wk-horse-grid" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => <span key={index} className="wk-horse-skel" />)}
        </div>
      )}
      {horses && !horses.length && <p className="wk-empty gx-glass">No horses with clips yet.</p>}
      {horses && horses.length > 0 && !shown.length && <p>No horses match that search.</p>}
      {!!shown.length && (
        <ul className="wk-horse-grid">
          {shown.map((horse) => (
            <li key={horse.id}>
              <button type="button" aria-pressed={selected === horse.id} onClick={() => onPick(selected === horse.id ? "" : horse.id)}>
                <span className="wk-frame">
                  {horse.posterUrl ? <img src={horse.posterUrl} alt="" /> : <span className="wk-horse-blank" aria-hidden="true" />}
                  <span className="wk-brand-copy"><b>STAYBLZ.</b><strong>{horse.name}</strong></span>
                </span>
                <strong>{horse.name}</strong>
                <HorsePedigreeLine horse={horse} />
                {(horse.clipCount >= 3 || horse.latest) && <small>{horse.clipCount >= 3 ? `${horse.clipCount} clips` : ""}{horse.clipCount >= 3 && horse.latest ? " · " : ""}{horse.latest ?? ""}</small>}
              </button>
              <AlertBell quiet kind="horse" targetId={horse.id} label={horse.name} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 801px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 801px)");
    const sync = () => setWide(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return wide;
}

function posterSrc(workout: Workout) {
  return clipPosterSources({
    posterUrl: workout.posterUrl,
    posterPath: workout.playback?.posterPath,
    youtubeId: workout.youtubeId,
    embedUrl: workout.playback?.embedUrl,
    url: workout.playback?.url || workout.sourceUrl,
  })[0] ?? "";
}

function timeBadge(time: string) {
  return time.startsWith(":") ? time : `:${time}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayISO() {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  return day.toISOString().slice(0, 10);
}

function recentDates() {
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setDate(day.getDate() - index);
    return day.toISOString().slice(0, 10);
  });
}

function relatedClips(workout: Workout, rows: WorkoutRow[]) {
  return rows.flatMap((row) => row.workouts).filter((clip) => clip.id !== workout.id && ((workout.horseId && clip.horseId === workout.horseId) || (workout.track && clip.track === workout.track))).slice(0, 6);
}

function PauseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
    </svg>
  );
}

function ClipStage({ workout, playing, embed, onPlay, onEnded }: {
  workout: Workout;
  playing: boolean;
  embed: string;
  onPlay: () => void;
  onEnded: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(true);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(0);
  const file = workout.playback?.kind === "file" && workout.playback.mediaPath ? workout.playback.mediaPath : "";
  const poster = posterSrc(workout);
  if (!playing) {
    return (
      <div className="wk-stage">
        <button type="button" className="wk-stage-poster" aria-label="Play workout" onClick={onPlay}>
          <img src={poster} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />
          <span className="wk-play" aria-hidden="true"><PlayIcon /></span>
        </button>
      </div>
    );
  }
  if (file) {
    return (
      <div className="wk-stage is-file">
        <video
          ref={videoRef}
          src={file}
          poster={poster}
          playsInline
          autoPlay
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
          onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => setLength(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
          onEnded={onEnded}
        />
        <div className="wk-controls">
          <button
            type="button"
            className="wk-icon"
            aria-label={paused ? "Play" : "Pause"}
            onClick={() => {
              const node = videoRef.current;
              if (!node) return;
              if (node.paused) void node.play();
              else node.pause();
            }}
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </button>
          <input
            className="wk-scrub"
            type="range"
            min={0}
            max={length || 0}
            step={0.1}
            value={Math.min(at, length || 0)}
            aria-label="Scrub"
            onChange={(event) => {
              const next = Number(event.target.value);
              setAt(next);
              if (videoRef.current) videoRef.current.currentTime = next;
            }}
          />
        </div>
      </div>
    );
  }
  if (!embed) {
    return (
      <div className="wk-stage">
        <p className="wk-novideo">This clip has no video file yet.</p>
      </div>
    );
  }
  return (
    <div className="wk-stage">
      <iframe title={workout.title || "Workout video"} src={embed} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
    </div>
  );
}

export function WorkoutPlayer({ workout, queue = [], onClose, onChange }: { workout: Workout; queue?: Workout[]; onClose: () => void; onChange: (workout: Workout) => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [following, setFollowing] = useState(workout.following);
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  useEffect(() => setFollowing(workout.following), [workout.following]);

  async function confirm(accept: boolean) {
    if (!workout.horseId) return;
    setBusy("match");
    try {
      const body = await api.post<{ workout?: unknown }>(`/api/tv/workouts/${workout.id}/confirm`, { horseId: workout.horseId, accept });
      const next = parseWorkout(body.workout) ?? { ...workout, suggested: false };
      onChange(next);
      setNote(accept ? "Saved as your horse." : "Left unmatched.");
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "That match could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function follow() {
    if (!workout.ownerId) return;
    setBusy("follow");
    const next = !following;
    setFollowing(next);
    try {
      const result = await community.follow(workout.ownerId, next);
      setFollowing(result.isFollowing);
    } catch {
      setFollowing(!next);
      setNote("Follow could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function share() {
    setBusy("share");
    setNote("");
    try {
      await community.createPost({
        body: workout.description || workout.title,
        horseId: workout.horseId,
        visibility: "members",
        shareable: true,
      });
      setNote("Posted to the feed. The public page shows this poster and description.");
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "The feed post could not be saved.");
    } finally {
      setBusy("");
    }
  }

  const [playing, setPlaying] = useState(false);
  const workoutClip = !workout.category || workout.category === "workouts";
  const pedigree = [workout.sire, workout.dam].filter(Boolean).join(" x ");
  const credit = sourceCredit(workout.sourceName);
  const categoryLabel = CATEGORY_LABEL[workout.category] ?? workout.category;
  const embed = workout.playback?.embedUrl || (workout.youtubeId ? youtubeEmbedUrl(workout.youtubeId) : "");
  return createPortal(
    <div className="wk-player gx-layer" role="dialog" aria-modal="true" aria-labelledby="wk-player-title" data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"}>
      <header className="wk-player-bar">
        <div className="wk-player-title">
          <h2 id="wk-player-title"><ClipName workout={workout} /></h2>
        </div>
        <div className="wk-player-tools">
          <button type="button" className="wk-icon" aria-label="Share" disabled={busy === "share"} onClick={() => void share()}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>
          </button>
          <button type="button" className="wk-icon" aria-label="Close" onClick={onClose}><span aria-hidden="true">×</span></button>
        </div>
      </header>
      <ClipStage
        workout={workout}
        playing={playing}
        embed={embed}
        onPlay={() => setPlaying(true)}
        onEnded={() => { const next = queue.find((clip) => clip.id !== workout.id); if (next) { setPlaying(false); onChange(next); } }}
      />
      <aside className="wk-info">
        <div className="wk-info-card gx-glass">
          <strong className="wk-name">{clipTitle(workout)}</strong>
          <ul className="wk-facts">
            {workoutClip ? (
              <>
                {workout.time && <li><span>Time</span><strong>{timeBadge(workout.time)}</strong></li>}
                {workout.date && <li><span>Date</span><strong>{workout.date}</strong></li>}
                {workout.track && <li><span>Track</span><strong>{workout.track}</strong></li>}
                {pedigree && <li><span>Sire x dam</span><strong>{pedigree}</strong></li>}
                {workout.trainer && <li><span>Trainer</span><strong>{workout.trainer}</strong></li>}
                {workout.gate && <li><span>Gate</span><strong>{workout.gate}</strong></li>}
              </>
            ) : (
              <>
                {workout.date && <li><span>Date</span><strong>{workout.date}</strong></li>}
                {categoryLabel && <li><span>Category</span><strong>{categoryLabel}</strong></li>}
              </>
            )}
          </ul>
          {credit && workout.sourceUrl.startsWith("https://") && (
            <a className="wk-credit" href={workout.sourceUrl} target="_blank" rel="noreferrer">
              {credit}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M14 5h5v5" /><path d="M19 5 10 14" /><path d="M19 13v6H5V5h6" /></svg>
            </a>
          )}
        </div>
        {workout.category !== "races" && workout.suggested && workout.horseId && (
          <div className="wk-match gx-glass" role="status">
            <p><strong>Suggested match</strong></p>
            <p className="care-note">This is not verified.</p>
            <div className="wk-actions">
              <button type="button" className="cm-btn cm-btn-primary" disabled={busy === "match"} onClick={() => void confirm(true)}>Yes, that's my horse</button>
              <button type="button" className="cm-btn" disabled={busy === "match"} onClick={() => void confirm(false)}>Not mine</button>
            </div>
          </div>
        )}
        {note && <p role="status">{note}</p>}
        {queue.some((clip) => clip.id !== workout.id) && (
          <div className="wk-upnext">
            <h3>Up next</h3>
            {queue.filter((clip) => clip.id !== workout.id).map((clip) => (
              <button key={clip.id} type="button" onClick={() => { setPlaying(false); onChange(clip); }}>
                <span className="wk-frame wk-mini">{posterSrc(clip) && <img src={posterSrc(clip)} alt="" />}<span className="wk-brand-copy"><strong>{clipTitle(clip)}</strong></span></span>
                <span>
                  <strong>{clipTitle(clip)}</strong>
                  <small>{clip.track}</small>
                </span>
              </button>
            ))}
          </div>
        )}
      </aside>
      {workoutClip && workout.ownerId && (
        <div className="wk-dock">
          <button type="button" className={`cm-btn${following ? "" : " cm-btn-primary"}`} aria-pressed={following} disabled={busy === "follow"} onClick={() => void follow()}>
            {following ? "Unfollow" : "Follow"}
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Workouts tab on a horse profile. */
export function HorseWorkouts({ horseId, horseName }: { horseId: string; horseName: string; mine?: boolean }) {
  const [clips, setClips] = useState<Workout[] | null>(null);
  const [open, setOpen] = useState<Workout | null>(null);
  const [late, setLate] = useState(false);
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    setClips(null);
    setLate(false);
    const timer = window.setTimeout(() => controller.abort(), 8000);
    api.get<unknown>(`/api/horses/${horseId}/workouts`, { signal: controller.signal, timeoutMs: 8000 }).then((body) => {
      if (live) setClips(readList(body));
    }).catch(() => {
      if (!live) return;
      if (controller.signal.aborted) setLate(true);
      else setClips([]);
    }).finally(() => window.clearTimeout(timer));
    return () => {
      live = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [horseId]);
  return (
    <section className="wk wk-horse gx-glass" id="horse-workouts" aria-labelledby="horse-workouts-title">
      <AlertHost />
      <div className="wk-head">
        <h2 id="horse-workouts-title">Workouts</h2>
        <Link to="/tv?tab=workouts">All workouts</Link>
        <AlertBell kind="horse" targetId={horseId} label={horseName}>Alert me when {horseName} has a new workout</AlertBell>
      </div>
      {clips === null && !late && <p role="status">Loading workouts…</p>}
      {clips === null && late && <p role="status">Workouts are taking longer than usual. Nothing is listed until they arrive.</p>}
      {clips && !clips.length && <p>No workouts yet. We'll alert you when one posts.</p>}
      {!!clips?.length && <WorkoutRail title="" workouts={clips.filter((clip) => (!clip.horseName || clip.horseName === horseName) && (!clip.horseId || clip.horseId === horseId))} onOpen={setOpen} />}
      {open && <WorkoutPlayer workout={open} queue={clips ?? []} onClose={() => setOpen(null)} onChange={setOpen} />}
    </section>
  );
}
