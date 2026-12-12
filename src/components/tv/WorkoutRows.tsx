import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useParams } from "react-router-dom";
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

const ROW_ORDER = ["yours", "los-alamitos", "today", "sales", "shows"];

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
  const [breeds, setBreeds] = useState<string[]>([]);
  const [track, setTrack] = useState("");
  const [breed, setBreed] = useState("");
  const [date, setDate] = useState("");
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
      const kinds = new Set<string>();
      for (const row of next) {
        for (const clip of row.workouts) {
          if (clip.track) names.add(clip.track);
          if (clip.breed) kinds.add(clip.breed);
        }
      }
      setTracks([...names].sort());
      setBreeds([...kinds].sort());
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
      <div className="wk-filters">
        <label>
          <span>Track</span>
          <select aria-label="Track" value={track} onChange={(event) => setTrack(event.target.value)}>
            <option value="">All tracks</option>
            {tracks.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>
          <span>Breed</span>
          <select aria-label="Breed" value={breed} onChange={(event) => setBreed(event.target.value)}>
            <option value="">All breeds</option>
            {breeds.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>
          <span>Date</span>
          <input aria-label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
      </div>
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
          <button key={workout.id} type="button" className="wk-poster" onClick={() => onOpen(workout)}>
            {workout.posterUrl ? <img src={workout.posterUrl} alt="" /> : <span className="wk-poster-fallback">Workout</span>}
            <strong>{workout.horseName || workout.title}</strong>
            <small>{[workout.track, workout.date].filter(Boolean).join(" · ")}</small>
          </button>
        ))}
      </div>
    </div>
  );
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

  const pedigree = [workout.sire, workout.dam].filter(Boolean).join(" x ");
  const credit = workout.sourceName ? `Video: ${workout.sourceName}` : "";
  return createPortal(
    <div className="wk-player gx-layer" role="dialog" aria-modal="true" aria-labelledby="wk-player-title" data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"}>
      <header className="wk-player-bar">
        <h2 id="wk-player-title">{workout.horseName || workout.title}</h2>
        <button type="button" className="cm-btn" onClick={onClose}>Close</button>
      </header>
      <div className="wk-stage">
        <iframe title={workout.title || "Workout video"} src={youtubeEmbedUrl(workout.youtubeId)} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
      <aside className="wk-info">
        <p>{workout.description}</p>
        <ul className="wk-facts">
          {workout.time && <li><span>Time</span><strong>{workout.time}</strong></li>}
          {workout.gate && <li><span>Gate</span><strong>{workout.gate}</strong></li>}
          {workout.trainer && <li><span>Trainer</span><strong>{workout.trainer}</strong></li>}
          {pedigree && <li><span>Sire x dam</span><strong>{pedigree}</strong></li>}
        </ul>
        {workout.suggested && workout.horseId && (
          <div className="wk-match" role="status">
            <p><strong>Suggested match: is this your horse?</strong></p>
            <div className="wk-actions">
              <button type="button" className="cm-btn cm-btn-primary" disabled={busy === "match"} onClick={() => void confirm(true)}>Yes, this is my horse</button>
              <button type="button" className="cm-btn" disabled={busy === "match"} onClick={() => void confirm(false)}>Not my horse</button>
            </div>
          </div>
        )}
        <div className="wk-actions">
          {workout.ownerId && (
            <button type="button" className={`cm-btn${following ? "" : " cm-btn-primary"}`} aria-pressed={following} disabled={busy === "follow"} onClick={() => void follow()}>
              {following ? "Unfollow" : "Follow"}
            </button>
          )}
          <button type="button" className="cm-btn cm-btn-primary" disabled={busy === "share"} onClick={() => void share()}>Share to feed</button>
          {workout.horseId && <Link className="cm-btn" to={`/community/horses/${workout.horseId}`}>Open the horse</Link>}
        </div>
        {credit && (
          workout.sourceUrl.startsWith("https://")
            ? <p className="wk-credit"><a href={workout.sourceUrl} target="_blank" rel="noreferrer">{credit}</a></p>
            : <p className="wk-credit">{credit}</p>
        )}
        {note && <p role="status">{note}</p>}
      </aside>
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
  const suggested = mine ? clips?.find((clip) => clip.suggested) : undefined;
  return (
    <section className="wk wk-horse gx-glass" id="horse-workouts" aria-labelledby="horse-workouts-title">
      <h2 id="horse-workouts-title">Workouts</h2>
      {clips === null && <p role="status">Loading workouts…</p>}
      {suggested && <p role="status">Suggested match: is this your horse? {suggested.horseName || horseName}</p>}
      {clips && !clips.length && <p>No workout videos for {horseName} yet.</p>}
      <div className="wk-horse-rail">
        {clips?.map((clip) => (
          <button key={clip.id} type="button" className="wk-poster" onClick={() => setOpen(clip)}>
            {clip.posterUrl ? <img src={clip.posterUrl} alt="" /> : <span className="wk-poster-fallback">Workout</span>}
            <strong>{clip.title || clip.date}</strong>
          </button>
        ))}
      </div>
      {open && <WorkoutPlayer workout={open} onClose={() => setOpen(null)} onChange={setOpen} />}
    </section>
  );
}
