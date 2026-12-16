import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, nominationsApi, type HubTrackCard } from "./api";
import { displayTrackName, photoSrc, shownPhoto } from "./HubPhoto";
import { trackInitials } from "./trackMedia";
import { LoadState } from "./ui";

const STATE_NAMES: Record<string, string> = {
  AR: "Arkansas",
  AZ: "Arizona",
  CA: "California",
  CO: "Colorado",
  DE: "Delaware",
  FL: "Florida",
  IA: "Iowa",
  IL: "Illinois",
  IN: "Indiana",
  KY: "Kentucky",
  LA: "Louisiana",
  MD: "Maryland",
  MN: "Minnesota",
  NE: "Nebraska",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  OH: "Ohio",
  OK: "Oklahoma",
  PA: "Pennsylvania",
  TX: "Texas",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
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
  if (key === "all-weather") return "All-weather";
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function hasSurface(track: HubTrackCard, surface: string): boolean {
  if (!surface) return true;
  return (track.surfaces ?? []).some((item) => item.toLowerCase() === surface.toLowerCase());
}

/** Tracks from GET /api/nominations/tracks. Search never says "No results". */
export default function TrackDirectory({ suggest = false }: { suggest?: boolean }) {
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
    const order = ["dirt", "turf", "synthetic", "all-weather"];
    return [...found].sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)) || a.localeCompare(b));
  }, [tracks]);

  const shown = (tracks ?? []).filter((track) => {
    if (state && (track.state ?? "").toUpperCase() !== state.toUpperCase()) return false;
    if (!hasSurface(track, surface)) return false;
    if (!q) return true;
    const hay = `${track.name} ${track.city ?? ""} ${track.state ?? ""} ${stateLabel(track.state ?? "")}`.toLowerCase();
    return hay.includes(q);
  });

  const suggestedStates = shown.length
    ? []
    : states
        .filter((code) => {
          if (!q) return true;
          const label = `${code} ${stateLabel(code)}`.toLowerCase();
          return label.includes(q) || label.startsWith(q.slice(0, 1));
        })
        .slice(0, 6);
  const stateIdeas = suggestedStates.length ? suggestedStates : states.slice(0, 6);
  const ideas = shown.length
    ? []
    : (tracks ?? [])
        .filter((track) => {
          if (state && (track.state ?? "").toUpperCase() === state.toUpperCase()) return true;
          if (q && track.name.toLowerCase().startsWith(q.slice(0, 1))) return true;
          return stateIdeas.some((code) => (track.state ?? "").toUpperCase() === code.toUpperCase());
        })
        .slice(0, 4);

  if (suggest) {
    const picks = (tracks ?? []).slice(0, 4);
    return (
      <div className="nom-panel nom-tracks">
        <LoadState loading={tracks === null && !error} error="" onRetry={() => setAttempt((n) => n + 1)} />
        {picks.length ? (
          <ul className="nom-track-list">
            {picks.map((track) => (
              <li key={track.id}>
                <TrackCard track={track} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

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
              ? "No track in this list is marked with that surface. Try Any surface, a different spelling, or another state."
              : "Try a different spelling, or one of these states."}
          </p>
          {stateIdeas.length ? (
            <div className="nom-chips" role="group" aria-label="Suggested states">
              {stateIdeas.map((code) => (
                <button key={code} type="button" className="nom-chip" onClick={() => { setState(code); setQuery(""); setSurface(""); }}>
                  {stateLabel(code)}
                </button>
              ))}
            </div>
          ) : null}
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
  const [failed, setFailed] = useState(false);
  const photo = failed ? null : shownPhoto(track.photo);
  const where = place(track);
  return (
    <Link className="nom-track-card gx-glass" to={`/nominations/tracks/${track.id}`}>
      {photo ? <img src={photoSrc(photo.url)} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <span className="nom-track-initials" aria-hidden="true">{trackInitials(displayTrackName(track.name))}</span>}
      <span>
        <strong>{displayTrackName(track.name)}</strong>
        {where ? <small>{where}</small> : null}
      </span>
    </Link>
  );
}
