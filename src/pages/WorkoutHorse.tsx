import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import FollowPromptBanner from "../components/racing/FollowPrompt";
import HorseShareSheet from "../share/HorseShareSheet";
import { previewFromHorse } from "../share/horseLinks";
import { api, ApiError } from "../api";
import { community, type Horse } from "../components/community/api";
import StatusPage from "../components/status/StatusPage";
import { WorkoutPlayer } from "../components/tv/WorkoutRows";
import { useFeatures } from "../features/flags";
import { parseWorkout, sourceCredit, type Workout } from "../tv/workoutShare";
import "./workout-horse.css";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";

type ClipPlayback = NonNullable<Workout["playback"]>;

type Clip = {
  id: string;
  title: string;
  credit: string;
  date: string;
  time: string;
  horseName: string;
  matchLabel: string | null;
  matchedHorseId: string | null;
  posterUrl: string;
  playback?: ClipPlayback;
};

type Stub = {
  id: string;
  name: string;
  breed: string;
  status: string;
  claimCta: boolean;
  followerCount: number;
  following: boolean;
  clips: Clip[];
  sire?: string;
  dam?: string;
  damSire?: string;
};

const CREDIT_URL = "https://losalamitos.com/";

function breedLabel(breed: string) {
  if (breed === "quarter_horse") return "Quarter Horse";
  if (breed === "thoroughbred") return "Thoroughbred";
  if (breed === "paint") return "Paint";
  return breed;
}

function sameBreed(a: string, b: string) {
  return breedLabel(a).toLowerCase() === breedLabel(b).toLowerCase();
}

function readPlayback(raw: unknown): ClipPlayback | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Record<string, unknown>;
  const posterPath = typeof row.posterPath === "string" ? row.posterPath : undefined;
  if (row.kind === "file" && typeof row.mediaPath === "string") return { kind: "file", mediaPath: row.mediaPath, posterPath };
  if (row.kind === "youtube") return { kind: "youtube", embedUrl: typeof row.embedUrl === "string" ? row.embedUrl : undefined, posterPath };
  if (row.kind === "link" && typeof row.url === "string") return { kind: "link", url: row.url };
  return undefined;
}

function readStub(body: unknown): Stub | { redirect: string } | null {
  if (!body || typeof body !== "object") return null;
  const row = body as { redirect?: { horseId?: string }; horse?: Record<string, unknown> };
  if (row.redirect?.horseId) return { redirect: row.redirect.horseId };
  const horse = row.horse;
  if (!horse || typeof horse.id !== "string" || typeof horse.name !== "string") return null;
  const clips = Array.isArray(horse.clips) ? horse.clips : [];
  return {
    id: horse.id,
    name: horse.name,
    breed: typeof horse.breed === "string" ? horse.breed : "",
    sire: typeof horse.sire === "string" ? horse.sire : "",
    dam: typeof horse.dam === "string" ? horse.dam : "",
    damSire: typeof horse.damSire === "string" ? horse.damSire : "",
    status: typeof horse.status === "string" ? horse.status : "unclaimed",
    claimCta: horse.claimCta === true,
    followerCount: typeof horse.followerCount === "number" ? horse.followerCount : 0,
    following: horse.following === true,
    clips: clips.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const clip = item as Record<string, unknown>;
      if (typeof clip.id !== "string") return [];
      return [{
        id: clip.id,
        title: typeof clip.title === "string" ? clip.title : "",
        credit: typeof clip.credit === "string" && clip.credit ? clip.credit : "Los Alamitos",
        date: typeof clip.date === "string" ? clip.date : "",
        time: typeof clip.time === "string" ? clip.time : "",
        horseName: typeof clip.horse_name === "string" ? clip.horse_name : typeof clip.horseName === "string" ? clip.horseName : "",
        matchLabel: typeof clip.matchLabel === "string" ? clip.matchLabel : null,
        matchedHorseId: typeof clip.matchedHorseId === "string" ? clip.matchedHorseId : null,
        posterUrl: typeof clip.posterUrl === "string" ? clip.posterUrl : "",
        playback: readPlayback(clip.playback),
      }];
    }),
  };
}

function asWorkout(clip: Clip, horseName: string): Workout {
  return {
    id: clip.id,
    title: clip.title || horseName,
    description: "",
    posterUrl: clip.posterUrl || clip.playback?.posterPath || "",
    youtubeId: "",
    sourceName: clip.credit.replace(/^video:\s*/i, "").trim() || "Los Alamitos",
    sourceUrl: clip.playback?.kind === "link" && clip.playback.url ? clip.playback.url : CREDIT_URL,
    playback: clip.playback,
    track: "Los Alamitos",
    breed: "",
    date: clip.date,
    time: clip.time || null,
    gate: null,
    trainer: null,
    sire: null,
    dam: null,
    horseId: null,
    horseName: clip.horseName || horseName,
    category: "workouts",
    ownerId: null,
    following: false,
    suggested: !!clip.matchedHorseId,
    verified: false,
  };
}

export function workoutHorseTitle(name: string, count: number) {
  return `${name} · Seen in ${count} Los Alamitos workout${count === 1 ? "" : "s"}`;
}

export default function WorkoutHorsePage() {
  const { id = "" } = useParams();
  const flags = useFeatures();
  const navigate = useNavigate();
  const [stub, setStub] = useState<Stub | null>(null);
  const [missing, setMissing] = useState(false);
  const [open, setOpen] = useState<Workout | null>(null);
  const [sheet, setSheet] = useState(false);
  const [mine, setMine] = useState<Horse[] | null>(null);
  const [busy, setBusy] = useState("");
  const [params, setParams] = useSearchParams();
  const [promptOff, setPromptOff] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!flags.workoutHorseIndex || !id) return;
    let live = true;
    setMissing(false);
    api.get<unknown>(`/api/workout-horses/${id}`).then((body) => {
      if (!live) return;
      const next = readStub(body);
      if (!next) { setMissing(true); return; }
      if ("redirect" in next) { navigate(`/community/horses/${next.redirect}${window.location.search}`, { replace: true }); return; }
      setStub(next);
      document.title = workoutHorseTitle(next.name, next.clips.length);
    }).catch((error) => {
      if (live) setMissing(error instanceof ApiError ? error.status === 404 || error.status === 401 : true);
    });
    return () => { live = false; };
  }, [flags.workoutHorseIndex, id, navigate]);

  async function follow() {
    if (!stub || busy) return;
    setBusy("follow");
    const next = !stub.following;
    setStub({ ...stub, following: next, followerCount: stub.followerCount + (next ? 1 : -1) });
    try {
      if (next) await api.post(`/api/workout-horses/${stub.id}/follow`, {});
      else await api.delete(`/api/workout-horses/${stub.id}/follow`);
    } catch {
      setStub(stub);
    } finally {
      setBusy("");
    }
  }

  async function openClaim() {
    setSheet(true);
    if (mine) return;
    try {
      const me = await community.me();
      const list = me.person ? await community.personHorses(me.person.id) : { horses: [] };
      setMine((list.horses ?? []).filter((horse) => horse.mine !== false && sameBreed(horse.breed, stub?.breed ?? "")));
    } catch {
      setMine([]);
    }
  }

  async function confirm(horseId: string) {
    if (!stub) return;
    setBusy("claim");
    try {
      const body = await api.post<{ redirect?: { horseId?: string } }>(`/api/workout-horses/${stub.id}/confirm`, { horseId });
      navigate(`/community/horses/${body.redirect?.horseId || horseId}`);
    } finally {
      setBusy("");
    }
  }

  async function openClip(clip: Clip) {
    const fallback = asWorkout(clip, stub?.name || clip.horseName || "Workout");
    setOpen(fallback);
    if (clip.playback) return;
    try {
      const body = await api.get<{ workout?: unknown }>(`/api/tv/workouts/${clip.id}`);
      const full = parseWorkout(body.workout);
      if (full) setOpen(full);
    } catch {
      /* Older horse payloads omit playback. The workout route still has it. */
    }
  }

  if (!flags.workoutHorseIndex || missing) return <StatusPage kind="not-found" />;
  if (!stub) {
    return (
      <div className="wh-skel" role="status" aria-label="Loading this horse">
        <span />
        <span />
        <span />
      </div>
    );
  }

  const clips = stub.clips;
  const match = clips.find((clip) => clip.matchedHorseId)?.matchLabel;
  const count = clips.length;
  const track = (clips[0]?.credit || "Los Alamitos").replace(/^video:\s*/i, "").trim() || "Los Alamitos";
  return (
    <article className="wh">
      {params.get("promptFollow") === "1" && !promptOff && !stub.following && (
        <FollowPromptBanner
          name={stub.name}
          busy={busy === "follow"}
          onDismiss={() => {
            setPromptOff(true);
            const next = new URLSearchParams(params);
            next.delete("promptFollow");
            setParams(next, { replace: true });
          }}
          onFollow={() => void follow()}
        />
      )}
      <header className="wh-head gx-glass">
        <p className="wh-kicker">Workout horse · {track}</p>
        <h1>{stub.name}</h1>
        <HorsePedigreeLine horse={stub} wrap />
        <div className="wh-pills">
          {stub.breed && <span className="wh-chip">{breedLabel(stub.breed)}</span>}
          {stub.claimCta && <span className="wh-chip is-open">Unclaimed</span>}
        </div>
        <p className="wh-seen">Seen in {count} {track} workout{count === 1 ? "" : "s"}</p>
        {match && <p className="wh-suggest">{match}</p>}
        <div className="wh-actions">
          <button type="button" className="cm-btn" onClick={() => setSharing(true)}>Share</button>
          <button type="button" className={`wh-follow${stub.following ? " is-on" : ""}`} aria-pressed={stub.following} disabled={busy === "follow"} onClick={() => void follow()}>
            <Bell filled={stub.following} />
            {stub.following ? "Following" : "Follow"}
          </button>
          {stub.claimCta && <button type="button" className="cm-btn cm-btn-primary" onClick={() => void openClaim()}>Is this your horse? Claim it</button>}
        </div>
      </header>
      {sharing && (
        <HorseShareSheet
          horse={previewFromHorse({ name: stub.name, breed: breedLabel(stub.breed) })}
          onClose={() => setSharing(false)}
        />
      )}
      {clips.length === 0 && (
        <div className="wh-empty gx-glass">
          <h2>No clips yet</h2>
          <p>When a workout is linked to {stub.name}, it will show up here.</p>
        </div>
      )}
      <ul className="wh-clips">
        {clips.map((clip) => (
          <li key={clip.id}>
            <button type="button" className="wh-clip" onClick={() => void openClip(clip)}>
              <span className="wh-frame">
                {clip.posterUrl && <img src={clip.posterUrl} alt="" />}
                <b>STAYBLZ.</b>
                <strong>{stub.name}</strong>
              </span>
              <span className="tvg-play" aria-hidden="true">▶</span>
            </button>
            <div className="wh-detail">
              {clip.date && <p><span>Date</span> {clip.date}</p>}
              <p><span>Track</span> {track}</p>
              {clip.time && <p><span>Time</span> <strong>{clip.time.startsWith(":") ? clip.time : `:${clip.time}`}</strong></p>}
              {sourceCredit(clip.credit || "Los Alamitos") && (
                <a href={CREDIT_URL}>{sourceCredit(clip.credit || "Los Alamitos")}</a>
              )}
            </div>
          </li>
        ))}
      </ul>
      <HorsesToWatch currentId={stub.id} />
      {sheet && createPortal(
        <div className="wh-sheet gx-layer" role="dialog" aria-modal="true" aria-labelledby="wh-claim-title">
          <button type="button" className="wh-scrim" aria-label="Close" onClick={() => setSheet(false)} />
          <div className="wh-sheet-card gx-glass">
            <h2 id="wh-claim-title">Claim {stub.name}</h2>
            <p>Pick one of your {breedLabel(stub.breed)} horses.</p>
            {mine === null && <p role="status">Loading your horses…</p>}
            {mine && !mine.length && <p>You don't have a {breedLabel(stub.breed)} horse to attach this to.</p>}
            <ul>
              {(mine ?? []).map((horse) => (
                <li key={horse.id}>
                  <button type="button" disabled={busy === "claim"} onClick={() => void confirm(horse.id)}>{horse.name}</button>
                </li>
              ))}
            </ul>
            <button type="button" className="cm-btn" onClick={() => setSheet(false)}>Cancel</button>
          </div>
        </div>,
        document.body,
      )}
      {open && <WorkoutPlayer workout={open} onClose={() => setOpen(null)} onChange={setOpen} />}
    </article>
  );
}

function HorsesToWatch({ currentId }: { currentId: string }) {
  const [horses, setHorses] = useState<{ id: string; name: string }[] | null>(null);
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let live = true;
    api.get<{ horses?: { id?: string; name?: string }[] }>("/api/tv/horses").then((body) => {
      const list = (body.horses ?? []).flatMap((horse) => (
        horse.id && horse.name && horse.id !== currentId ? [{ id: horse.id, name: horse.name }] : []
      ));
      if (live) setHorses(list);
    }).catch(() => live && setHorses([]));
    return () => { live = false; };
  }, [currentId]);
  if (!horses || horses.length < 3) return null;
  return (
    <section className="wh-watch" aria-labelledby="wh-watch-title">
      <h2 id="wh-watch-title">Horses to watch</h2>
      <ul>
        {horses.map((horse) => (
          <li key={horse.id} className="gx-glass">
            <Link to={`/workout-horses/${horse.id}`}>
              <span className="wh-frame"><b>STAYBLZ.</b><strong>{horse.name}</strong></span>
              <span>{horse.name}</span>
              <HorsePedigreeLine horse={horse} />
            </Link>
            <button type="button" className={`wh-follow${followed[horse.id] ? " is-on" : ""}`} aria-pressed={!!followed[horse.id]} onClick={() => setFollowed((current) => ({ ...current, [horse.id]: !current[horse.id] }))}>
              {followed[horse.id] ? "Following" : "Follow"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Bell({ filled }: { filled: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
      <path d="M10 21a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
