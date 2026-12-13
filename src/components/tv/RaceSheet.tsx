import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { AlertBell } from "../../tv/tvAlerts";

export type BroadcastRace = {
  id: string;
  number: number;
  postTime?: string | null;
  breed?: string | null;
  distance?: string;
  startSec?: number | null;
  confidence?: string | null;
  label?: string | null;
  runners?: { program?: string; horse?: string; suggested?: boolean }[];
};

export function useVideoRaces(videoId: string, enabled: boolean) {
  const [races, setRaces] = useState<BroadcastRace[]>([]);
  useEffect(() => {
    if (!enabled || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      setRaces([]);
      return;
    }
    let cancel = false;
    api.get<{ races: BroadcastRace[] }>(`/api/tv/races?video=${videoId}`).then((body) => {
      if (!cancel) setRaces(Array.isArray(body?.races) ? body.races : []);
    }).catch(() => {
      if (!cancel) setRaces([]);
    });
    return () => { cancel = true; };
  }, [videoId, enabled]);
  return races;
}

function shortBreed(breed?: string | null) {
  if (!breed) return "";
  if (/quarter/i.test(breed)) return "QH";
  if (/thoroughbred/i.test(breed)) return "TB";
  if (/harness|standard/i.test(breed)) return "SB";
  return breed;
}

function shortDistance(distance?: string) {
  return (distance ?? "").replace(/yards?/i, "yd").replace(/\s+/g, " ").trim();
}

export function RaceSheet({ races, onJump }: { races: BroadcastRace[]; onJump: (race: BroadcastRace) => void }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState("");
  if (!races.length || typeof document === "undefined") return null;
  return (
    <>
      <button type="button" className="tvg-btn tvg-races-btn" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        Races · {races.length}
      </button>
      {open && createPortal(
        <div className="tvg-race-layer">
          <button type="button" className="tvg-scrim" aria-label="Close races" onClick={() => setOpen(false)} />
          <div className="tvg-race-sheet gx-glass" role="dialog" aria-modal="true" aria-labelledby="tvg-races-title">
            <header className="tvg-race-bar">
              <h2 id="tvg-races-title">Races · {races.length}</h2>
              <button type="button" className="tvg-icon-btn" aria-label="Close races" onClick={() => setOpen(false)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </header>
            <ul className="tvg-race-list">
              {races.map((race) => {
                const approx = race.label === "Approx" || race.confidence === "medium";
                const shown = expanded === race.id;
                const detail = [race.postTime && `Post ${race.postTime}`, shortBreed(race.breed), shortDistance(race.distance)].filter(Boolean).join(" · ");
                return (
                  <li key={race.id} className="tvg-race-card gx-glass">
                    <div className="tvg-race-row">
                      <button type="button" className="tvg-race-jump" aria-expanded={shown} onClick={() => setExpanded(shown ? "" : race.id)}>
                        <strong>Race {race.number}{approx ? " · Approx" : ""}</strong>
                        <small>{detail}</small>
                      </button>
                      <button type="button" className="tvg-watch-pill" onClick={() => { onJump(race); setOpen(false); }}>Watch</button>
                    </div>
                    {shown && (
                      <div className="tvg-race-body">
                        <button type="button" className="tvg-watch-pill is-solid" onClick={() => { onJump(race); setOpen(false); }}>Watch this race</button>
                        {(race.runners ?? []).map((runner) => (
                          <div key={`${race.id}-${runner.program}-${runner.horse}`} className="tvg-race-runner">
                            <strong>{runner.horse}</strong>
                            {runner.suggested && <span className="tvg-match">Suggested match · Not verified</span>}
                            {runner.horse && <AlertBell kind="horse" targetId={runner.horse} label={runner.horse}>Alert me when {runner.horse} runs</AlertBell>}
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

export type HorseBroadcast = {
  id: string;
  date?: string;
  track?: string;
  number?: number;
  postTime?: string | null;
  breed?: string | null;
  suggested?: boolean;
  watch?: { videoId: string; t: number | null } | null;
};

export function HorseBroadcasts({ horseId, horseName }: { horseId: string; horseName: string }) {
  const [races, setRaces] = useState<HorseBroadcast[] | null>(null);
  useEffect(() => {
    let cancel = false;
    api.get<{ races: HorseBroadcast[] }>(`/api/horses/${horseId}/races`).then((body) => {
      if (!cancel) setRaces(Array.isArray(body?.races) ? body.races : []);
    }).catch(() => {
      if (!cancel) setRaces([]);
    });
    return () => { cancel = true; };
  }, [horseId]);
  if (!races?.length) return null;
  return (
    <section className="cm-card gx-glass" aria-labelledby="horse-broadcasts">
      <h2 id="horse-broadcasts">Races on TV</h2>
      <ul className="tvg-horse-races">
        {races.map((race) => (
          <li key={race.id}>
            <div>
              <strong>{race.track} · Race {race.number}</strong>
              <small>{[race.date, race.postTime && `Post ${race.postTime}`, race.breed].filter(Boolean).join(" · ")}</small>
              {race.suggested && <span>Suggested match · Not verified</span>}
            </div>
            {race.watch?.videoId ? (
              <Link className="tvg-watch-pill" to={`/tv?watch=${race.watch.videoId}${race.watch.t ? `&t=${race.watch.t}` : ""}`}>Watch this race</Link>
            ) : (
              <AlertBell kind="horse" targetId={horseId} label={horseName}>Alert me when {horseName} runs</AlertBell>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
