import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fmtDay } from "../appTime";
import StayblzBriefLoader from "../ai/StayblzBriefLoader";
import { canOpenRaceWatch, fetchPastRaces, finishLabel, raceWatchHref, type PastRaceRow } from "./raceVideoApi";
import "./race-replays.css";

const PAGE = 20;

export default function HorsePastRaces({
  horseId,
  name,
  code,
  breed,
}: {
  horseId?: string | null;
  name: string;
  code?: string | null;
  breed?: string | null;
}) {
  const [races, setRaces] = useState<PastRaceRow[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [moreBusy, setMoreBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setPhase("loading");
    setRaces([]);
    setHasMore(false);
    setOffset(0);
    fetchPastRaces({ id: horseId, name, code, breed, limit: PAGE, offset: 0 }, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setRaces(page?.races ?? []);
        setHasMore(!!page?.hasMore);
        setOffset(page?.races.length ?? 0);
        setPhase("ready");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setPhase("error");
      });
    return () => controller.abort();
  }, [horseId, name, code, breed, attempt]);

  async function loadMore() {
    if (moreBusy || !hasMore) return;
    setMoreBusy(true);
    try {
      const page = await fetchPastRaces({ id: horseId, name, code, breed, limit: PAGE, offset });
      if (!page) return;
      setRaces((current) => [...current, ...page.races]);
      setHasMore(page.hasMore);
      setOffset((current) => current + page.races.length);
    } catch {
      setPhase("error");
    } finally {
      setMoreBusy(false);
    }
  }

  if (!name.trim() && !horseId) return null;

  return (
    <section className="rx-past gx-glass" aria-labelledby="rx-past-title">
      <header className="rx-past-head">
        <p className="rx-kicker">Past races</p>
        <h2 id="rx-past-title">Past races</h2>
        {phase === "ready" && races.length ? (
          <p className="rx-count">{races.length}{hasMore ? "+" : ""} {races.length === 1 && !hasMore ? "race" : "races"}</p>
        ) : null}
      </header>
      {phase === "loading" ? <StayblzBriefLoader compact compactLabel="Loading past races…" /> : null}
      {phase === "error" ? (
        <div className="rx-note" role="alert">
          <p>Past races couldn't be loaded.</p>
          <button type="button" className="rx-quiet" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      ) : null}
      {phase === "ready" && races.length === 0 ? <p className="rx-note">No past races are on file for {name} yet.</p> : null}
      {races.length > 0 ? (
        <ol className="rx-past-list">
          {races.map((race) => {
            const to = canOpenRaceWatch(race)
              ? raceWatchHref(race.raceId, { ...race, horseName: name, code: code === "harness" || code === "gallops" ? code : undefined })
              : "";
            const body = (
              <>
                <span className="rx-past-track">{race.track}</span>
                <span className="rx-past-meta">
                  <span>{fmtDay(race.date) || race.date}</span>
                  {race.raceNumber != null ? <span>Race {race.raceNumber}</span> : null}
                  {race.race ? <span>{race.race}</span> : null}
                </span>
                <span className="rx-past-finish">{finishLabel(race.finish, race.fieldSize)}</span>
              </>
            );
            return (
              <li key={race.raceId}>
                {to ? (
                  <Link className="rx-past-row" to={to} state={{ pastRace: race, horseName: name }}>
                    {body}
                  </Link>
                ) : (
                  <div className="rx-past-row">{body}</div>
                )}
                {race.video && to ? (
                  <Link className="rx-video" to={to} state={{ pastRace: race, horseName: name }} aria-label={`Watch ${race.track} race ${race.raceNumber ?? ""} replay`.trim()}>
                    Video
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      {hasMore ? (
        <button type="button" className="rx-quiet rx-more" onClick={() => void loadMore()} disabled={moreBusy}>
          {moreBusy ? "Loading more…" : "Load more"}
        </button>
      ) : null}
    </section>
  );
}
