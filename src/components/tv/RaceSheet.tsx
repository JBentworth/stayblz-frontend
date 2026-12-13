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

export function RaceSheet({ races, onJump }: { races: BroadcastRace[]; onJump: (startSec: number) => void }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState("");
  const host = typeof document === "undefined" ? null : document.querySelector(".tvg-screen");
  if (!races.length) return null;
  return (
    <>
      <button type="button" className="tvg-btn tvg-races-btn" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        Races · {races.length}
      </button>
      {open && host && createPortal(
        <div className="tvg-race-dock">
          <div className="tvg-race-sheet gx-glass" role="dialog" aria-modal="false" aria-labelledby="tvg-races-title">
            <header className="tvg-race-bar">
              <h2 id="tvg-races-title">Races · {races.length}</h2>
              <button type="button" className="tvg-icon-btn" aria-label="Close races" onClick={() => setOpen(false)}>Close</button>
            </header>
            <ul className="tvg-race-list">
              {races.map((race) => {
                const approx = race.label === "Approx" || race.confidence === "medium";
                const details = [race.postTime && `Post ${race.postTime}`, race.breed, race.distance].filter(Boolean).join(" · ");
                const shown = expanded === race.id;
                return (
                  <li key={race.id} className="tvg-race-card gx-glass">
                    <button type="button" className="tvg-race-jump" aria-expanded={shown} onClick={() => setExpanded(shown ? "" : race.id)}>
                      <strong>Race {race.number}</strong>
                      <span>{details}</span>
                      {approx && <em>Approx</em>}
                    </button>
                    {shown && (
                      <div className="tvg-race-body">
                        {(race.runners ?? []).map((runner) => (
                          <div key={`${race.id}-${runner.program}-${runner.horse}`} className="tvg-race-runner">
                            <strong>{runner.horse}</strong>
                            {runner.suggested && <span className="tvg-match">Suggested match · Not verified</span>}
                            {runner.horse && <AlertBell kind="horse" targetId={runner.horse} label={runner.horse}>Alert me when {runner.horse} runs</AlertBell>}
                          </div>
                        ))}
                        <button type="button" className="tvg-watch-pill" onClick={() => { onJump(race.startSec ?? 0); setOpen(false); }}>Watch this race</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>,
        host,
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
