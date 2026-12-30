import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { followsApi } from "../components/racing/follows";

type FoalRace = {
  horseName: string;
  racingHorseId: string | null;
  parentName: string;
  parentRole: "self" | "dam" | "sire";
  relation?: "self" | "foal";
  raceDate: string;
  track: string;
  raceNumber: number | null;
  status: "entered" | "scratched" | "result";
  position: number | null;
  following: boolean;
};

function statusLine(race: FoalRace) {
  if (race.status === "scratched") return "Scratched";
  if (race.status === "result" && race.position) return `Finished ${race.position}`;
  return "Entered";
}

function relationLine(race: FoalRace) {
  if (race.relation === "self" || race.parentRole === "self") return "In your inventory";
  return race.parentRole === "dam" ? `Foal of ${race.parentName}` : `By ${race.parentName}`;
}

export default function FoalRacePanel() {
  const [races, setRaces] = useState<FoalRace[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    const c = new AbortController();
    api
      .get<{ races: FoalRace[] }>("/api/foal-races", { signal: c.signal })
      .then((body) => {
        setError("");
        setRaces(Array.isArray(body.races) ? body.races : []);
      })
      .catch((reason: unknown) => {
        if (c.signal.aborted) return;
        setError("Foal race updates couldn't be loaded.");
        setRaces([]);
        void reason;
      });
    return () => c.abort();
  }, []);

  async function follow(race: FoalRace) {
    if (!race.racingHorseId) return;
    setBusy(race.horseName);
    try {
      await followsApi.set("horse", race.racingHorseId, true);
      setRaces((list) => (list ?? []).map((row) => (row.horseName === race.horseName ? { ...row, following: true } : row)));
    } catch {
        setError("That horse couldn't be followed yet.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="cm-card gx-glass foal-race-panel" id="foal-races" aria-labelledby="foal-races-title">
      <h2 id="foal-races-title">Race updates</h2>
      <p className="cm-muted">When a horse in My horses or your barn is entered or has a result, it shows here. Foals of those horses show too. Follow a horse to keep getting those updates.</p>
      {error ? <p className="cm-error" role="alert">{error}</p> : null}
      {races === null ? <p role="status">Loading race updates…</p> : null}
      {races && races.length === 0 && !error ? <p className="cm-muted">No horses in your inventory, and no foals of those horses, are entered in the next two weeks.</p> : null}
      {races && races.length > 0 ? (
        <ul className="foal-race-list">
          {races.map((race) => (
            <li key={`${race.horseName}-${race.raceDate}-${race.track}-${race.raceNumber ?? ""}`}>
              <div>
                <strong>{race.horseName}</strong>
                <small>
                  {relationLine(race)}
                  {race.raceDate ? ` · ${race.raceDate}` : ""}
                  {race.track ? ` · ${race.track}` : ""}
                  {race.raceNumber ? ` · race ${race.raceNumber}` : ""}
                  {` · ${statusLine(race)}`}
                </small>
              </div>
              <div className="foal-race-actions">
                {race.racingHorseId ? <Link className="cm-btn" to={`/racing/horses/${race.racingHorseId}`}>Open racing page</Link> : null}
                {race.racingHorseId ? (
                  <button type="button" className="cm-btn cm-btn-primary" disabled={race.following || busy === race.horseName} onClick={() => void follow(race)}>
                    {race.following ? "Following" : "Follow"}
                  </button>
                ) : (
                  <span className="cm-muted">Follow opens when this horse has a racing page.</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
