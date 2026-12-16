import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, nominationsApi, type HubTrackCard } from "./api";
import { shownPhoto } from "./HubPhoto";
import { trackInitials } from "./trackMedia";
import { LoadState } from "./ui";

const STATE_NAMES: Record<string, string> = {
  KY: "Kentucky",
  NY: "New York",
  CA: "California",
  FL: "Florida",
  TX: "Texas",
  OK: "Oklahoma",
  NM: "New Mexico",
  MD: "Maryland",
};

function stateLabel(code: string): string {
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
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function hasSurface(track: HubTrackCard, surface: string): boolean {
  if (!surface) return true;
  return (track.surfaces ?? []).some((item) => item.toLowerCase() === surface.toLowerCase());
}

/** Tracks from GET /api/nominations/tracks. Search never says "No results". */
export default function TrackDirectory() {
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [surface, setSurface] = useState("");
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
    const extras = [...found].filter((item) => item !== "dirt" && item !== "turf").sort();
    return ["dirt", "turf", ...extras];
  }, [tracks]);

  const shown = (tracks ?? []).filter((track) => {
    if (state && (track.state ?? "").toUpperCase() !== state.toUpperCase()) return false;
    if (!hasSurface(track, surface)) return false;
    if (!q) return true;
    const hay = `${track.name} ${track.city ?? ""} ${track.state ?? ""} ${stateLabel(track.state ?? "")}`.toLowerCase();
    return hay.includes(q);
  });

  const suggestions = shown.length
    ? []
    : (tracks ?? [])
        .filter((track) => (state ? (track.state ?? "").toUpperCase() === state.toUpperCase() : true))
        .filter((track) => (q ? track.name.toLowerCase().startsWith(q.slice(0, 1)) : true))
        .slice(0, 4);
  const nearby = suggestions.length ? suggestions : (tracks ?? []).filter((track) => track.state && state && track.state !== state).slice(0, 4);
  const ideas = shown.length ? [] : suggestions.length ? suggestions : nearby.length ? nearby : (tracks ?? []).slice(0, 4);

  return (
    <div className="nom-panel nom-tracks">
      <header className="nom-head">
        <h2>Tracks</h2>
        <p className="nom-lead">One place for a track's official pages, race days, and nomination deadlines.</p>
      </header>
      <label className="nom-search">
        <span className="sr-only">Search tracks</span>
        <input value={query} placeholder="Track or city" aria-label="Search tracks" onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="nom-chips" role="group" aria-label="State">
        <button type="button" className="nom-chip" aria-pressed={state === ""} onClick={() => setState("")}>All states</button>
        {states.map((code) => (
          <button key={code} type="button" className="nom-chip" aria-pressed={state.toUpperCase() === code.toUpperCase()} onClick={() => setState(code)}>
            {stateLabel(code)}
          </button>
        ))}
      </div>
      <div className="nom-chips" role="group" aria-label="Surface">
        <button type="button" className="nom-chip" aria-pressed={surface === ""} onClick={() => setSurface("")}>Any surface</button>
        {surfaces.map((item) => (
          <button key={item} type="button" className="nom-chip" aria-pressed={surface === item} onClick={() => setSurface(item)}>
            {surfaceLabel(item)}
          </button>
        ))}
      </div>
      <LoadState loading={tracks === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {tracks && shown.length ? (
        <ul className="nom-track-list">
          {shown.map((track) => (
            <li key={track.id}>
              <TrackCard track={track} />
            </li>
          ))}
        </ul>
      ) : null}
      {tracks && !shown.length && !error ? (
        <div className="nom-card gx-glass">
          <p>{q ? "Nothing in this list matches that spelling." : "Nothing in this list matches those filters."}</p>
          <p className="nom-lead">
            {surface
              ? "No track in this list is marked with that surface. Try Any surface, or a different spelling."
              : state
                ? `Other tracks${ideas.length ? "" : ` in ${stateLabel(state)}`}, or try a different spelling.`
                : "Try a different spelling, or pick a state."}
          </p>
          {ideas.length ? (
            <ul className="nom-track-list">
              {ideas.map((track) => (
                <li key={track.id}>
                  <TrackCard track={track} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function TrackCard({ track }: { track: HubTrackCard }) {
  const photo = shownPhoto(track.photo);
  const where = place(track);
  return (
    <Link className="nom-track-card gx-glass" to={`/nominations/tracks/${track.id}`}>
      {photo ? <img src={photo.url} alt="" /> : <span className="nom-track-initials" aria-hidden="true">{trackInitials(track.name)}</span>}
      <span>
        <strong>{track.name}</strong>
        {where ? <small>{where}</small> : null}
      </span>
    </Link>
  );
}
