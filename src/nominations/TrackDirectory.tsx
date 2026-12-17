import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, nominationsApi, type HubRaceDay, type HubTrackCard } from "./api";
import { BreedBadges } from "./BreedBadges";
import { matchesBreed, sortForHorse } from "./breeds";
import { displayTrackName, PhotoCredit, photoSrc, shownPhoto } from "./HubPhoto";
import { dayLabel } from "./format";
import { pastelFor, trackInitials } from "./trackMedia";
import { LoadState } from "./ui";

const STATE_NAMES: Record<string, string> = {
  AR: "Arkansas", AZ: "Arizona", CA: "California", CO: "Colorado", DE: "Delaware", FL: "Florida",
  IA: "Iowa", IL: "Illinois", IN: "Indiana", KY: "Kentucky", LA: "Louisiana", MD: "Maryland",
  MN: "Minnesota", NE: "Nebraska", NJ: "New Jersey", NM: "New Mexico", NY: "New York", OH: "Ohio",
  OK: "Oklahoma", PA: "Pennsylvania", TX: "Texas", VA: "Virginia", WA: "Washington", WV: "West Virginia",
};

export function stateLabel(code: string): string {
  const key = code.trim().toUpperCase();
  return key.length === 2 ? STATE_NAMES[key] ?? code : code;
}

function place(track: HubTrackCard): string {
  const state = track.state ? stateLabel(track.state) : "";
  return [track.city, state].filter(Boolean).join(", ");
}

function surfaceLabel(value: string): string {
  const key = value.toLowerCase();
  if (key === "dirt") return "Dirt";
  if (key === "turf") return "Turf";
  if (key === "all-weather") return "All-weather";
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function hasSurface(track: HubTrackCard, surface: string): boolean {
  if (!surface) return true;
  return (track.surfaces ?? []).some((item) => item.toLowerCase() === surface.toLowerCase());
}

function nextDay(days: HubRaceDay[]): HubRaceDay | null {
  return [...days].sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}

/** Tracks from GET /api/nominations/tracks. Search never says "No results". */
const BREED_FILTERS = [
  { id: "", label: "All breeds" },
  { id: "thoroughbred", label: "TB" },
  { id: "quarter_horse", label: "QH" },
  { id: "both", label: "TB + QH" },
  { id: "paint", label: "Paint" },
  { id: "appaloosa", label: "Appaloosa" },
  { id: "arabian", label: "Arabian" },
];

export default function TrackDirectory({ suggest = false }: { suggest?: boolean }) {
  const [params] = useSearchParams();
  const horseBreed = params.get("horse") ? params.get("breed") ?? "" : "";
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [surface, setSurface] = useState("");
  const [breed, setBreed] = useState(() => (BREED_FILTERS.some((item) => item.id === params.get("breed")) ? params.get("breed") ?? "" : ""));
  const [sheet, setSheet] = useState(false);
  const [tracks, setTracks] = useState<HubTrackCard[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const q = query.trim().toLowerCase();

  useEffect(() => {
    let live = true;
    setError("");
    nominationsApi
      .hubTracks("")
      .then((rows) => {
        if (live) setTracks(rows);
      })
      .catch((reason) => {
        if (!live) return;
        setTracks([]);
        setError(reason instanceof ApiError ? reason.message : "The track list couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const states = useMemo(
    () => [...new Set((tracks ?? []).map((track) => track.state).filter((item): item is string => !!item))].sort(),
    [tracks],
  );
  const surfaces = useMemo(() => {
    const found = new Set<string>();
    for (const track of tracks ?? []) for (const item of track.surfaces ?? []) found.add(item.toLowerCase());
    const order = ["dirt", "turf", "synthetic", "all-weather"];
    return [...found].sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)) || a.localeCompare(b));
  }, [tracks]);

  const shown = sortForHorse(
    (tracks ?? []).filter((track) => {
      if (state && (track.state ?? "").toUpperCase() !== state.toUpperCase()) return false;
      if (!hasSurface(track, surface)) return false;
      if (!matchesBreed(track.breeds, breed)) return false;
      if (!q) return true;
      const hay = `${track.name} ${displayTrackName(track.name)} ${track.city ?? ""} ${track.state ?? ""} ${stateLabel(track.state ?? "")}`.toLowerCase();
      return hay.includes(q);
    }),
    horseBreed,
  );
  const upcoming = (tracks ?? []).flatMap((track) => {
    const day = nextDay(track.nextRaceDays);
    return day ? [{ id: track.id, name: displayTrackName(track.name), date: day.date }] : [];
  }).slice(0, 4);
  const filtered = Boolean(q || state || surface || breed);
  const ideas = shown.length
    ? []
    : (tracks ?? []).filter((track) => !q || track.name.toLowerCase().startsWith(q.slice(0, 1)) || (track.state ?? "").toLowerCase().startsWith(q.slice(0, 1))).slice(0, 3);

  if (suggest) {
    return (
      <div className="nom-tracks">
        <LoadState loading={tracks === null && !error} error="" onRetry={() => setAttempt((n) => n + 1)} />
        <ul className="nom-track-list">
          {(tracks ?? []).slice(0, 3).map((track) => (
            <li key={track.id}><TrackCard track={track} /></li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="nom-tracks">
      <header className="nom-tracks-head">
        <h2>Tracks</h2>
        <p>Official pages, race days, and deadlines.</p>
      </header>
      <label className="nom-glass-search">
        <SearchIcon />
        <input value={query} placeholder="Search tracks or cities" aria-label="Search tracks" onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="nom-filter-row">
        <button type="button" className="nom-filter-btn" aria-expanded={sheet} aria-haspopup="dialog" onClick={() => setSheet(true)}>
          {state ? stateLabel(state) : "State"}
        </button>
        <div className="nom-seg" role="group" aria-label="Surface">
          <button type="button" aria-pressed={surface === ""} onClick={() => setSurface("")}>Any</button>
          {surfaces.map((item) => (
            <button key={item} type="button" aria-pressed={surface === item} onClick={() => setSurface(item)}>{surfaceLabel(item)}</button>
          ))}
        </div>
        <div className="nom-seg" role="group" aria-label="Breed">
          {BREED_FILTERS.map((item) => (
            <button key={item.id || "all"} type="button" aria-pressed={breed === item.id} onClick={() => setBreed(item.id)}>{item.label}</button>
          ))}
        </div>
        {filtered ? <button type="button" className="nom-clear" onClick={() => { setQuery(""); setState(""); setSurface(""); setBreed(""); }}>Clear</button> : null}
      </div>
      {sheet ? (
        <div className="nom-sheet-back" onClick={() => setSheet(false)}>
          <div className="nom-sheet gx-glass" role="dialog" aria-label="State" onClick={(event) => event.stopPropagation()}>
            <div className="nom-sheet-bar">
              <strong>State</strong>
              <button type="button" onClick={() => setSheet(false)}>Done</button>
            </div>
            <button type="button" aria-pressed={state === ""} onClick={() => { setState(""); setSheet(false); }}>All states</button>
            {states.map((code) => (
              <button key={code} type="button" aria-pressed={state.toUpperCase() === code.toUpperCase()} onClick={() => { setState(code); setSheet(false); }}>
                {stateLabel(code)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {upcoming.length ? (
        <div className="nom-soon">
          <span>Upcoming</span>
          {upcoming.map((item) => (
            <Link key={`${item.id}-${item.date}`} to={`/nominations/tracks/${item.id}`}>{item.name} · {dayLabel(item.date)}</Link>
          ))}
        </div>
      ) : null}
      {error ? <LoadState loading={false} error={error} onRetry={() => setAttempt((n) => n + 1)} /> : null}
      {tracks === null && !error ? <CardSkeleton /> : null}
      {tracks && shown.length ? (
        <ul className="nom-track-list">
          {shown.map((track) => (
            <li key={track.id}><TrackCard track={track} /></li>
          ))}
        </ul>
      ) : null}
      {tracks && !shown.length && !error ? (
        <div className="nom-miss">
          <p>{q ? "Nothing in this list matches that spelling." : "Nothing in this list matches those filters."}</p>
          <p>Try a different spelling, or another state.</p>
          {ideas.length ? (
            <ul className="nom-track-list">
              {ideas.map((track) => (
                <li key={track.id}><TrackCard track={track} /></li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function CardSkeleton() {
  return (
    <ul className="nom-track-list" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <li key={item} className="nom-track-skel"><span /><span /><span /></li>
      ))}
    </ul>
  );
}

function TrackCard({ track }: { track: HubTrackCard }) {
  const [failed, setFailed] = useState(false);
  const photo = failed ? null : shownPhoto(track.photo);
  const where = place(track);
  const day = nextDay(track.nextRaceDays);
  const name = displayTrackName(track.name);
  return (
    <div className="nom-track-card">
      <div className="nom-photo-slot">
        {photo?.url ? (
          <img src={photoSrc(photo.url)} alt="" width={640} height={360} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        ) : (
          <span className="nom-track-initials" style={{ ["--nom-pastel" as string]: pastelFor(track.state ?? name) }} aria-hidden="true">
            <strong>{trackInitials(name)}</strong>
            {track.state ? <small>{stateLabel(track.state)}</small> : null}
          </span>
        )}
        <Link className="nom-photo-cover" to={`/nominations/tracks/${track.id}`} tabIndex={-1} aria-hidden="true" />
        {photo?.url ? <PhotoCredit photo={photo} /> : null}
      </div>
      <Link className="nom-track-copy" to={`/nominations/tracks/${track.id}`}>
        <strong>{name}</strong>
        <BreedBadges breeds={track.breeds} />
        {where ? <small>{where}</small> : null}
        {(track.surfaces ?? []).length ? (
          <span className="nom-tags">{(track.surfaces ?? []).slice(0, 3).map((item) => <em key={item}>{surfaceLabel(item)}</em>)}</span>
        ) : null}
        {day ? <small>Next {dayLabel(day.date)}</small> : null}
      </Link>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
    </svg>
  );
}
