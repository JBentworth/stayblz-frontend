import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../appTime";
import {
  canOpenRaceWatch,
  fetchPastRaceSearch,
  finishLabel,
  pastRaceSearchReady,
  profileHref,
  raceWatchHref,
  type PastRaceSearchPage,
} from "./raceVideoApi";
import "./race-replays.css";

export default function PastRaceSearch({ query }: { query: string }) {
  const text = query.trim();
  const [page, setPage] = useState<PastRaceSearchPage | null>(null);
  const [phase, setPhase] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    if (!pastRaceSearchReady(text)) {
      setPage(null);
      setPhase("idle");
      return;
    }
    const controller = new AbortController();
    setPhase("loading");
    fetchPastRaceSearch(text, controller.signal, { limit: 8 })
      .then((body) => {
        if (controller.signal.aborted) return;
        setPage(body);
        setPhase("ready");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setPhase("error");
      });
    return () => controller.abort();
  }, [text]);

  if (!pastRaceSearchReady(text)) return null;
  const horses = page?.horses ?? [];
  const results = page?.results ?? [];
  if (phase === "ready" && horses.length === 0 && results.length === 0) return null;

  return (
    <section className="rx-search gx-glass" aria-labelledby="rx-search-title">
      <header className="rx-past-head">
        <p className="rx-kicker">Past races</p>
        <h2 id="rx-search-title">Horses and results</h2>
      </header>
      {phase === "loading" ? <p className="rx-note" role="status">Searching past races…</p> : null}
      {phase === "error" ? <p className="rx-note" role="alert">Past race search couldn't be loaded.</p> : null}
      {horses.length > 0 ? (
        <ul className="rx-search-horses">
          {horses.map((horse) => {
            const href = profileHref(horse.profilePath, horse.name, horse.code);
            return (
              <li key={horse.horseKey || horse.name}>
                {href ? <Link to={href}>{horse.name}</Link> : <strong>{horse.name}</strong>}
                <small>
                  {[horse.starts != null ? `${horse.starts} ${horse.starts === 1 ? "start" : "starts"}` : "", horse.lastDate ? `Last raced ${fmtDay(horse.lastDate)}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </li>
            );
          })}
        </ul>
      ) : null}
      {results.length > 0 ? (
        <ul className="rx-search-races">
          {results.map((row) => {
            const to = canOpenRaceWatch(row) ? raceWatchHref(row.raceId, row) : "";
            const body = (
              <>
                <strong>{row.horseName}</strong>
                <small>
                  {[row.track, row.date ? fmtDay(row.date) : "", row.raceNumber != null ? `Race ${row.raceNumber}` : "", finishLabel(row.finish, row.fieldSize)]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </>
            );
            return (
              <li key={`${row.raceId}-${row.horseKey}`}>
                {to ? <Link to={to} state={{ pastRace: row, horseName: row.horseName }}>{body}</Link> : <div className="rx-past-row">{body}</div>}
                {row.video ? <span className="rx-video-flag">Video</span> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
