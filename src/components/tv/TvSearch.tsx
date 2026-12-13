import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { AlertBell } from "../../tv/tvAlerts";

const RECENT_KEY = "stayblz.tv-recent";

type HorseHit = {
  id?: string;
  horseId?: string;
  name?: string;
  breed?: string | null;
  clipCount?: number;
  showCount?: boolean;
  claimed?: boolean;
};
type ClipHit = { id?: string; title?: string | null; horseName?: string | null; horseId?: string; track?: string | null; date?: string | null; kind?: string | null };
type AirHit = { title?: string; track?: string | null; channelName?: string | null; videoId?: string; startedAt?: string | null; startsAt?: string | null };
type Groups = {
  live?: AirHit[];
  upcoming?: AirHit[];
  horses?: HorseHit[];
  workouts?: ClipHit[];
  replays?: ClipHit[];
  sales?: ClipHit[];
  trending?: HorseHit[];
  tracks?: { name?: string; track?: string; clipCount?: number; showCount?: boolean }[];
  recent?: { name?: string; query?: string }[];
};

function readRecent() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

function remember(query: string) {
  const next = [query, ...readRecent().filter((item) => item.toLowerCase() !== query.toLowerCase())].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  return next;
}

function horseId(horse: HorseHit) {
  return horse.horseId || horse.id || "";
}

function horseName(horse: HorseHit) {
  return horse.name || "Horse";
}

function inWindow(value: string | null | undefined, days: number) {
  if (!value) return false;
  const then = new Date(value).getTime();
  if (!Number.isFinite(then)) return false;
  return Date.now() - then <= days * 86_400_000 && then <= Date.now() + 86_400_000;
}

export function TvSearch({ onHorse }: { onHorse: (name: string) => void }) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<Groups>({});
  const [suggest, setSuggest] = useState<Groups>({});
  const [recent, setRecent] = useState<string[]>(() => readRecent());
  const [when, setWhen] = useState<"" | "today" | "week">("");
  const [track, setTrack] = useState("");
  const [kind, setKind] = useState<"" | "workouts" | "replays" | "sales">("");
  const [tracksOpen, setTracksOpen] = useState(false);
  const [settled, setSettled] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState({ top: 0, left: 0, width: 0, sheet: false });

  useEffect(() => {
    if (!open || query.trim().length >= 2) return;
    const recentQuery = recent.join(",");
    let cancel = false;
    api.get<Groups>(`/api/tv/search/suggest?recent=${encodeURIComponent(recentQuery)}`).then((body) => {
      if (!cancel) setSuggest(body ?? {});
    }).catch(() => {
      if (!cancel) setSuggest({});
    });
    return () => { cancel = true; };
  }, [open, query, recent]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setGroups({});
      setSettled(false);
      return;
    }
    let cancel = false;
    const timer = window.setTimeout(() => {
      api.get<Groups>(`/api/tv/search?q=${encodeURIComponent(q)}`).then((body) => {
        if (!cancel) {
          setGroups(body ?? {});
          setSettled(true);
        }
      }).catch(() => {
        if (!cancel) {
          setGroups({});
          setSettled(true);
        }
      });
    }, 180);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const form = box.current?.querySelector("form");
      if (!form) return;
      const rect = form.getBoundingClientRect();
      const sheet = window.innerWidth < 900;
      setAnchor({ top: rect.bottom + 8, left: sheet ? 0 : rect.left, width: sheet ? window.innerWidth : rect.width, sheet });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, query]);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      const target = event.target as Node;
      if (box.current?.contains(target) || panel.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const searching = query.trim().length >= 2;
  const days = when === "today" ? 1 : when === "week" ? 7 : 0;
  const keepClip = (clip: ClipHit) => (!days || inWindow(clip.date, days)) && (!track || clip.track === track);
  const live = (groups.live ?? []).filter((item) => !track || item.track === track || item.channelName === track);
  const upcoming = (groups.upcoming ?? []).filter((item) => !track || item.track === track || item.channelName === track);
  const horses = groups.horses ?? [];
  const workouts = kind && kind !== "workouts" ? [] : (groups.workouts ?? []).filter(keepClip);
  const replays = kind && kind !== "replays" ? [] : (groups.replays ?? []).filter(keepClip);
  const sales = kind && kind !== "sales" ? [] : (groups.sales ?? []).filter(keepClip);
  const empty = searching && settled && !live.length && !upcoming.length && !horses.length && !workouts.length && !replays.length && !sales.length;
  const trackNames = [...new Set([
    ...live.map((item) => item.track || item.channelName || ""),
    ...(groups.workouts ?? []).map((item) => item.track || ""),
    ...(groups.replays ?? []).map((item) => item.track || ""),
    ...(groups.sales ?? []).map((item) => item.track || ""),
  ].filter(Boolean))];

  function choose(name: string) {
    const saved = remember(name);
    setRecent(saved);
    setQuery(name);
    onHorse(name);
    setOpen(false);
  }

  return (
    <div className="tvg-search-wrap" ref={box}>
      <form
        className="tvg-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim().length >= 2) choose(query.trim());
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          type="search"
          value={query}
          maxLength={80}
          placeholder="Find a horse, track or sale"
          aria-label="Search horses, tracks, sales, and shows"
          aria-controls={listId}
          aria-expanded={open}
          onFocus={() => setOpen(true)}
          onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
        />
        {query && (
          <button type="button" className="tvg-icon-btn" aria-label="Clear search" onClick={() => { setQuery(""); setGroups({}); setOpen(true); }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        )}
        <button type="submit" className="tvg-btn tvg-btn-primary">Search</button>
      </form>
      {open && createPortal(
        <div
          ref={panel}
          className={`tvg-search-sheet gx-glass${anchor.sheet ? " is-sheet" : ""}`}
          id={listId}
          role="listbox"
          aria-label="Search results"
          style={{ top: anchor.top, left: anchor.left, width: anchor.width }}
        >
          {searching && (
            <div className="tvg-suggest-chips" role="group" aria-label="Filter results">
              <button type="button" aria-pressed={when === "today"} onClick={() => setWhen(when === "today" ? "" : "today")}>Today</button>
              <button type="button" aria-pressed={when === "week"} onClick={() => setWhen(when === "week" ? "" : "week")}>This week</button>
              <button type="button" aria-pressed={!!track || tracksOpen} onClick={() => setTracksOpen((value) => !value)}>{track || "Track"}</button>
              <button type="button" aria-pressed={!!kind} onClick={() => setKind(kind ? "" : "replays")}>{kind ? (kind === "workouts" ? "Workouts" : kind === "sales" ? "Sales" : "Replays") : "Type"}</button>
              {(when || track || kind) && (
                <button type="button" onClick={() => { setWhen(""); setTrack(""); setKind(""); setTracksOpen(false); }}>× Clear filters</button>
              )}
            </div>
          )}
          {tracksOpen && !!trackNames.length && (
            <div className="tvg-suggest-tracks">
              <button type="button" aria-pressed={!track} onClick={() => { setTrack(""); setTracksOpen(false); }}>All tracks</button>
              {trackNames.map((name) => (
                <button key={name} type="button" aria-pressed={track === name} onClick={() => { setTrack(name); setTracksOpen(false); }}>{name}</button>
              ))}
            </div>
          )}
          {!searching && !!recent.length && <SuggestGroup title="Recent" rows={recent.map((name) => ({ key: name, label: name, onClick: () => choose(name) }))} />}
          {!searching && <HorseGroup title="Trending" horses={suggest.trending ?? []} onPick={choose} />}
          {!searching && <AirGroup title="Live now" rows={suggest.live ?? []} />}
          {!searching && <TrackGroup tracks={suggest.tracks ?? []} onPick={choose} />}
          {searching && <AirGroup title="Live" rows={live} />}
          {searching && <AirGroup title="Upcoming" rows={upcoming} />}
          {searching && <HorseGroup title="Horses" horses={horses} onPick={choose} />}
          {searching && <ClipGroup title="Workouts" clips={workouts} />}
          {searching && <ClipGroup title="Replays" clips={replays} />}
          {searching && <ClipGroup title="Sales" clips={sales} />}
          {empty && (
            <div className="tvg-suggest-empty">
              <p>Nothing matches {query.trim()}.</p>
              <HorseGroup title="Similar horses" horses={suggest.trending ?? []} onPick={choose} />
              <AirGroup title="What's live" rows={suggest.live ?? []} />
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}

function SuggestGroup({ title, rows }: { title: string; rows: { key: string; label: string; onClick: () => void }[] }) {
  if (!rows.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      {rows.map((row) => <button key={row.key} type="button" role="option" onClick={row.onClick}>{row.label}</button>)}
    </section>
  );
}

function groupTitle(title: string, count: number) {
  return count >= 3 ? `${title} · ${count}` : title;
}

function HorseGroup({ title, horses, onPick }: { title: string; horses: HorseHit[]; onPick: (name: string) => void }) {
  if (!horses.length) return null;
  return (
    <section>
      <h3>{groupTitle(title, horses.length)}</h3>
      {horses.map((horse) => {
        const name = horseName(horse);
        const id = horseId(horse);
        const count = horse.showCount && typeof horse.clipCount === "number" ? `${horse.clipCount} clips` : "";
        const body = (
          <span className="tvg-search-row">
            <span className="tvg-search-mark" aria-hidden="true">H</span>
            <span>
              <strong>{name}</strong>
              <small>{[horse.breed, count].filter(Boolean).join(" · ")}</small>
            </span>
          </span>
        );
        return (
          <div key={id || name}>
            {id ? (
              <Link to={`/community/horses/${id}`} state={{ tv: true }} role="option" onClick={() => onPick(name)}>{body}</Link>
            ) : (
              <button type="button" role="option" onClick={() => onPick(name)}>{body}</button>
            )}
            {!horse.clipCount && <AlertBell kind="horse" targetId={id || name} label={name}>Alert me when {name} has new video</AlertBell>}
          </div>
        );
      })}
    </section>
  );
}

function AirGroup({ title, rows }: { title: string; rows: AirHit[] }) {
  if (!rows.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      {rows.map((row) => (
        <p key={`${row.videoId ?? row.title}`} role="option">{[row.track || row.channelName, row.title].filter(Boolean).join(" · ")}</p>
      ))}
    </section>
  );
}

function ClipGroup({ title, clips }: { title: string; clips: ClipHit[] }) {
  if (!clips.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      {clips.map((clip, index) => (
        <p key={clip.id ?? `${title}-${index}`} role="option">{[clip.horseName, clip.title, clip.track].filter(Boolean).join(" · ")}</p>
      ))}
    </section>
  );
}

function TrackGroup({ tracks, onPick }: { tracks: { name?: string; track?: string; clipCount?: number; showCount?: boolean }[]; onPick: (name: string) => void }) {
  if (!tracks.length) return null;
  return (
    <section>
      <h3>Tracks</h3>
      {tracks.map((row) => {
        const name = row.track || row.name || "Track";
        const count = row.showCount && typeof row.clipCount === "number" ? `${row.clipCount} clips` : "";
        return <button key={name} type="button" role="option" onClick={() => onPick(name)}>{name}{count ? ` · ${count}` : ""}</button>;
      })}
    </section>
  );
}
