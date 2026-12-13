import { useEffect, useState } from "react";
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
  if (!races.length) return null;
  return (
    <>
      <button type="button" className="tvg-btn tvg-races-btn" aria-expanded={open} onClick={() => setOpen(true)}>
        Races · {races.length}
      </button>
      {open && (
        <div className="tvg-dialog-wrap">
          <button type="button" className="tvg-scrim" aria-label="Close races" onClick={() => setOpen(false)} />
          <div className="tvg-dialog gx-glass tvg-race-sheet" role="dialog" aria-modal="true" aria-labelledby="tvg-races-title">
            <header className="tvg-dialog-head">
              <h2 id="tvg-races-title">Races · {races.length}</h2>
              <button type="button" className="tvg-icon-btn" aria-label="Close races" onClick={() => setOpen(false)}>Close</button>
            </header>
            <ul className="tvg-race-list">
              {races.map((race) => (
                <li key={race.id}>
                  <button
                    type="button"
                    className="tvg-race-jump"
                    onClick={() => {
                      onJump(race.startSec ?? 0);
                      setOpen(false);
                    }}
                  >
                    <strong>Race {race.number}</strong>
                    <span>{[race.postTime && `Post ${race.postTime}`, race.breed, race.distance].filter(Boolean).join(" · ")}</span>
                    {(race.label === "Approx" || race.confidence === "medium") && <em>Approx</em>}
                  </button>
                  {!!race.runners?.some((runner) => runner.suggested) && (
                    <p className="tvg-suggested">Suggested match · Not verified</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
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
