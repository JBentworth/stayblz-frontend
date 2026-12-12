import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useParams } from "react-router-dom";
import { api, ApiError } from "../../api";
import { community } from "../community/api";
import { useFeatures } from "../../features/flags";
import {
  parseWorkout,
  youtubeEmbedUrl,
  type Workout,
  type WorkoutRow,
} from "../../tv/workoutShare";
import "./workout-rows.css";

const ROW_ORDER = ["your-horses", "yours", "los-alamitos", "workouts-of-the-day", "today", "sales", "shows"];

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
    const item = row as { id?: unknown; title?: unknown; workouts?: unknown };
    const workouts = Array.isArray(item.workouts) ? item.workouts.map(parseWorkout).filter((clip): clip is Workout => !!clip) : [];
    if (!workouts.length) return [];
    return [{ id: typeof item.id === "string" ? item.id : workouts[0].id, title: typeof item.title === "string" ? item.title : "Workouts", workouts }];
  }));
}

/** Netflix-style workout rows on Stayblz TV. Hidden when workoutVideos is off. */
export function WorkoutShelf() {
  const flags = useFeatures();
  const { workoutId = "" } = useParams();
  const [rows, setRows] = useState<WorkoutRow[] | null>(null);
  const [filtered, setFiltered] = useState<Workout[] | null>(null);
  const [tracks, setTracks] = useState<string[]>([]);
  const [track, setTrack] = useState("");
  const [breed, setBreed] = useState("");
  const [date, setDate] = useState("");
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
    }).catch((reason) => live && setError(reason instanceof ApiError ? reason.message : "Workouts could not be loaded."));
    return () => { live = false; };
  }, [flags.workoutVideos]);

  useEffect(() => {
    if (!flags.workoutVideos || (!track && !breed && !date)) {
      setFiltered(null);
      return;
    }
    const query = new URLSearchParams();
    if (track) query.set("track", track);
    if (breed) query.set("breed", breed);
    if (date) query.set("date", date);
    let live = true;
    api.get<unknown>(`/api/tv/workouts?${query}`).then((body) => {
      if (live) setFiltered(readList(body));
    }).catch(() => live && setFiltered([]));
    return () => { live = false; };
  }, [flags.workoutVideos, track, breed, date]);

  useEffect(() => {
    if (!workoutId || !rows) return;
    const found = rows.flatMap((row) => row.workouts).find((clip) => clip.id === workoutId);
    if (found) setOpen(found);
  }, [workoutId, rows]);

  if (!flags.workoutVideos) return null;

  const shown = filtered ?? rows?.flatMap((row) => row.workouts) ?? [];
  return (
    <section className="wk" aria-labelledby="wk-title">
      <div className="wk-head">
        <p className="tvg-kicker">Workouts</p>
        <h2 id="wk-title">Morning works and shows</h2>
      </div>
      <div className="wk-filters" role="group" aria-label="Filter workouts">
        <button type="button" aria-pressed={date === todayISO()} onClick={() => { setDate(date === todayISO() ? "" : todayISO()); setDateOpen(false); }}>Today</button>
        <button type="button" aria-pressed={date === yesterdayISO()} onClick={() => { setDate(date === yesterdayISO() ? "" : yesterdayISO()); setDateOpen(false); }}>Yesterday</button>
        <button type="button" aria-pressed={dateOpen} onClick={() => setDateOpen((open) => !open)}>Date</button>
        <button type="button" aria-pressed={!!track || trackOpen} onClick={() => setTrackOpen((open) => !open)}>{track || "Track"}</button>
        <button type="button" aria-pressed={breed === "Quarter Horse"} onClick={() => setBreed(breed === "Quarter Horse" ? "" : "Quarter Horse")}>QH</button>
        <button type="button" aria-pressed={breed === "Thoroughbred"} onClick={() => setBreed(breed === "Thoroughbred" ? "" : "Thoroughbred")}>TB</button>
      </div>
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
      {rows === null && !error && <p role="status">Loading workouts…</p>}
      {filtered ? (
        <WorkoutRail title="Matching workouts" workouts={filtered} onOpen={setOpen} />
      ) : (
        rows?.map((row) => <WorkoutRail key={row.id} title={row.title} workouts={row.workouts} onOpen={setOpen} />)
      )}
      {rows && !shown.length && !error && <p>No workout videos for that filter.</p>}
      {open && <WorkoutPlayer workout={open} onClose={() => setOpen(null)} onChange={setOpen} />}
    </section>
  );
}

function WorkoutRail({ title, workouts, onOpen }: { title: string; workouts: Workout[]; onOpen: (workout: Workout) => void }) {
  if (!workouts.length) return null;
  return (
    <div className="wk-row">
      <h3>{title}</h3>
      <div className="wk-rail">
        {workouts.map((workout) => (
          <button key={workout.id} type="button" className="wk-card" onClick={() => onOpen(workout)}>
            <span className="wk-frame">
              <img src={posterSrc(workout)} alt="" />
              <span className="wk-play" aria-hidden="true">▶</span>
              {workout.time && <span className="wk-time">{timeBadge(workout.time)}</span>}
            </span>
            <strong>{workout.horseName || workout.title}</strong>
            {workout.suggested && <span className="wk-chip">Suggested match · Not verified</span>}
            <small>{[workout.track, workout.date].filter(Boolean).join(" · ")}{workout.gate ? ` · Gate ${workout.gate}` : ""}</small>
            {workout.sourceName && <small>Video: {workout.sourceName}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}

function posterSrc(workout: Workout) {
  if (workout.posterUrl.startsWith("http") || workout.posterUrl.startsWith("data:")) return workout.posterUrl;
  if (workout.playback?.posterPath) return workout.playback.posterPath;
  if (workout.youtubeId) return `https://i.ytimg.com/vi/${workout.youtubeId}/hqdefault.jpg`;
  return `/api/tv/workouts/${workout.id}/poster`;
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

function WorkoutPlayer({ workout, onClose, onChange }: { workout: Workout; onClose: () => void; onChange: (workout: Workout) => void }) {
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
  const pedigree = [workout.sire, workout.dam].filter(Boolean).join(" x ");
  const credit = workout.sourceName ? `Video: ${workout.sourceName}` : "";
  const embed = workout.playback?.embedUrl || (workout.youtubeId ? youtubeEmbedUrl(workout.youtubeId) : "");
  return createPortal(
    <div className="wk-player gx-layer" role="dialog" aria-modal="true" aria-labelledby="wk-player-title" data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"}>
      <header className="wk-player-bar">
        <h2 id="wk-player-title">{workout.horseName || workout.title}</h2>
        <button type="button" className="wk-icon" aria-label="Close" onClick={onClose}><span aria-hidden="true">×</span></button>
      </header>
      <div className="wk-stage">
        {!playing ? (
          <button type="button" className="wk-stage-poster" aria-label="Play workout" onClick={() => setPlaying(true)}>
            <img src={posterSrc(workout)} alt="" />
            <span className="wk-play" aria-hidden="true">▶</span>
          </button>
        ) : workout.playback?.kind === "file" && workout.playback.mediaPath ? (
          <video src={workout.playback.mediaPath} poster={posterSrc(workout)} controls playsInline autoPlay />
        ) : (
          <iframe title={workout.title || "Workout video"} src={embed || "about:blank"} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        )}
      </div>
      <aside className="wk-info">
        <div className="wk-info-card gx-glass">
          <strong>{workout.horseName || workout.title}</strong>
          <ul className="wk-facts">
            {pedigree && <li><span>Sire x dam</span><strong>{pedigree}</strong></li>}
            {workout.trainer && <li><span>Trainer</span><strong>{workout.trainer}</strong></li>}
            {workout.time && <li><span>Time</span><strong>{timeBadge(workout.time)}</strong></li>}
            {workout.gate && <li><span>Gate</span><strong>{workout.gate}</strong></li>}
          </ul>
          {credit && workout.sourceUrl.startsWith("https://") && (
            <a className="wk-credit" href={workout.sourceUrl} target="_blank" rel="noreferrer">
              {credit}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M14 5h5v5" /><path d="M19 5 10 14" /><path d="M19 13v6H5V5h6" /></svg>
            </a>
          )}
        </div>
        {workout.suggested && workout.horseId && (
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
      </aside>
      <div className="wk-dock">
        {workout.ownerId && (
          <button type="button" className={`cm-btn${following ? "" : " cm-btn-primary"}`} aria-pressed={following} disabled={busy === "follow"} onClick={() => void follow()}>
            {following ? "Unfollow" : "Follow"}
          </button>
        )}
        <button type="button" className="cm-btn cm-btn-primary" disabled={busy === "share"} onClick={() => void share()}>Share</button>
      </div>
    </div>,
    document.body,
  );
}

/** Workouts tab on a horse profile. */
export function HorseWorkouts({ horseId, horseName, mine }: { horseId: string; horseName: string; mine: boolean }) {
  const [clips, setClips] = useState<Workout[] | null>(null);
  const [open, setOpen] = useState<Workout | null>(null);
  useEffect(() => {
    let live = true;
    api.get<unknown>(`/api/horses/${horseId}/workouts`).then((body) => {
      if (live) setClips(readList(body));
    }).catch(() => live && setClips([]));
    return () => { live = false; };
  }, [horseId]);
  const [alerts, setAlerts] = useState(false);
  return (
    <section className="wk wk-horse gx-glass" id="horse-workouts" aria-labelledby="horse-workouts-title">
      <div className="wk-head">
        <h2 id="horse-workouts-title">Workouts</h2>
        {mine && (
          <button type="button" className="cm-btn" aria-pressed={alerts} onClick={() => {
            const next = !alerts;
            setAlerts(next);
            void community.setRaceAlerts(horseId, next).catch(() => setAlerts(!next));
          }}>{alerts ? "Alerts on" : "Alert me"}</button>
        )}
      </div>
      {clips === null && <p role="status">Loading workouts…</p>}
      {clips && !clips.length && <p>No workouts yet. We'll alert you when one posts.</p>}
      {!!clips?.length && <WorkoutRail title={`${horseName}'s works`} workouts={clips} onOpen={setOpen} />}
      {open && <WorkoutPlayer workout={open} onClose={() => setOpen(null)} onChange={setOpen} />}
    </section>
  );
}
