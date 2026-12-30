import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { fmtDay } from "../appTime";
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

function ordinal(place: number) {
  const teen = place % 100;
  if (teen >= 11 && teen <= 13) return `${place}th`;
  if (place % 10 === 1) return `${place}st`;
  if (place % 10 === 2) return `${place}nd`;
  if (place % 10 === 3) return `${place}rd`;
  return `${place}th`;
}

function statusLine(race: FoalRace) {
  if (race.status === "scratched") return "Scratched";
  if (race.status === "result" && race.position) return `Finished ${ordinal(race.position)}`;
  return "Entered";
}

function relationLine(race: FoalRace) {
  if (race.relation === "self" || race.parentRole === "self") return "In your inventory";
  return race.parentRole === "dam" ? `Foal of ${race.parentName}` : `By ${race.parentName}`;
}

function trackLine(track: string) {
  return track
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function raceLine(race: FoalRace) {
  const track = race.track ? trackLine(race.track) : "";
  const number = race.raceNumber ? `Race ${race.raceNumber}` : "";
  return [track, number].filter(Boolean).join(" · ");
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
      <p className="cm-muted">Horses you keep, and their foals, when they are entered or have a result.</p>
      {error ? <p className="cm-error" role="alert">{error}</p> : null}
      {races === null ? <p role="status">Loading race updates…</p> : null}
      {races && races.length === 0 && !error ? <p className="cm-muted">No entries or results in the next two weeks.</p> : null}
      {races && races.length > 0 ? (
        <ul className="foal-race-list">
          {races.map((race) => (
            <li key={`${race.horseName}-${race.raceDate}-${race.track}-${race.raceNumber ?? ""}`}>
              <div className="foal-race-copy">
                {race.racingHorseId ? (
                  <Link className="foal-race-name" to={`/racing/horses/${race.racingHorseId}`}>{race.horseName}</Link>
                ) : (
                  <strong>{race.horseName}</strong>
                )}
                <p className="foal-race-meta">
                  <span>{relationLine(race)}</span>
                  {raceLine(race) ? <span>{raceLine(race)}</span> : null}
                  {race.raceDate ? <span>{fmtDay(race.raceDate) || race.raceDate}</span> : null}
                  <span className={`foal-race-status${race.status === "scratched" ? " is-scratch" : ""}`}>{statusLine(race)}</span>
                </p>
              </div>
              <div className="foal-race-actions">
                {race.racingHorseId ? (
                  <button
                    type="button"
                    className={`cm-btn cm-btn-ghost foal-race-follow${race.following ? " is-on" : ""}`}
                    disabled={race.following || busy === race.horseName}
                    onClick={() => void follow(race)}
                  >
                    {race.following ? "Following" : "Follow"}
                  </button>
                ) : (
                  <button type="button" className="cm-btn cm-btn-ghost foal-race-follow" disabled title="Follow opens when this horse has a racing page.">
                    Follow
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
