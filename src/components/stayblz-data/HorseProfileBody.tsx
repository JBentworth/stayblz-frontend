import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { dateLabel, ordinal } from "../racing/format";
import {
  enteredRaces,
  finishField,
  logLabel,
  pastRaces,
  resolveHeaderStats,
  type HorseHistoryRace,
} from "../../share/horseHistory";
import { horseSharePath, loadHorsePublicProfile, type HorsePublicProfile } from "../../share/horseProfile";
import type { HorseDetail, HorseStart, IndexCode, RaceWhere } from "./formfavApi";
import { Career } from "./CareerLookup";
import { Table, clock } from "./formfavUi";
import "./horse-profile.css";

export type HorseCardFacts = {
  sire?: string | null;
  dam?: string | null;
  damSire?: string | null;
  jockey?: string | null;
  trainer?: string | null;
  owner?: string | null;
  breeder?: string | null;
  age?: string | null;
  sex?: string | null;
  form?: string | null;
};

const whereOf = (s: HorseStart): RaceWhere | null =>
  s.raceNumber === null ? null : { date: s.date, code: s.code, tz: s.timezone, track: s.slug, race: s.raceNumber, country: s.country };

const shortDay = (iso: string) => (iso ? dateLabel(iso, "short") : "");

function fact(value: string | null | undefined): string {
  const shown = (value ?? "").trim();
  return shown || "Not on file";
}

function pedigreeLine(sire: string, dam: string, damSire: string): string {
  const parents = [sire, dam].filter(Boolean).join(" × ");
  if (parents && damSire) return `${parents} (${damSire})`;
  return parents || (damSire ? `Dam sire ${damSire}` : "");
}

function finishLabel(race: HorseHistoryRace): string {
  if (race.status === "scratched") return "Scratched";
  if (race.status === "entered") return "Entered";
  const field = finishField(race);
  if (field) return field;
  if (race.finish != null) return ordinal(race.finish);
  return "Not on file";
}

export default function HorseProfileBody({
  name,
  code,
  horse,
  card,
  extra,
  onRace,
}: {
  name: string;
  code: IndexCode;
  horse: HorseDetail | null;
  card?: HorseCardFacts | null;
  extra?: ReactNode;
  onRace: (where: RaceWhere) => void;
}) {
  const [profile, setProfile] = useState<HorsePublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setProfile(null);
    loadHorsePublicProfile(code, name, horse?.trainer ?? card?.trainer, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setProfile(next);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setProfile({ history: null, share: null, claim: null, workouts: [] });
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [card?.trainer, code, horse?.trainer, name]);

  const share = profile?.share;
  const claim = profile?.claim;
  const history = profile?.history ?? null;
  const sire = card?.sire || share?.sire || claim?.sire || "";
  const dam = card?.dam || share?.dam || claim?.dam || "";
  const damSire = card?.damSire || share?.damSire || claim?.damSire || "";
  const trainer = horse?.trainer || card?.trainer || share?.trainer || "";
  const jockey = horse?.jockey || card?.jockey || "";
  const owner = card?.owner || "";
  const breeder = card?.breeder || "";
  const stats = resolveHeaderStats(
    {
      starts: horse?.archive?.starts ?? horse?.starts ?? null,
      wins: horse?.archive?.wins ?? horse?.wins ?? null,
      places: horse?.archive?.places ?? horse?.places ?? null,
      earnings: null,
      statsWindow: horse?.archive ? "career" : horse ? "30-day" : "none",
      careerStats: history?.careerStats ?? null,
    },
    history,
    claim?.career ?? null,
  );
  const past = pastRaces(history);
  const upcoming = history?.upcoming;
  const entered = enteredRaces(history);
  const pageHref = horseSharePath(code, horse?.name ?? name, trainer);
  const line = pedigreeLine(sire, dam, damSire);
  const windowStarts = horse?.history ?? [];

  return (
    <div className="hp-body">
      <header className="hp-head">
        <p className="hp-kicker">{code === "harness" ? "Harness" : "Thoroughbred"} · Race data</p>
        <h2>{horse?.name ?? name}</h2>
        {line ? <p className="hp-facts">{line}</p> : <p className="hp-facts">Pedigree: Not on file</p>}
        <p className="hp-facts">
          {[
            share?.sex || claim?.sex || card?.sex,
            share?.age || claim?.age || card?.age,
            share?.color,
            share?.breed,
          ]
            .filter(Boolean)
            .join(" · ") || "Age, sex, and color: Not on file"}
        </p>
        {horse ? (
          horse.inWindow === false ? (
            <p className="hp-facts">
              Not raced in the US or Canada in the last 30 days
              {horse.lastStart ? ` · last raced ${shortDay(horse.lastStart.date)}` : ""}
            </p>
          ) : (
            <p className="hp-facts">
              Last 30 days in the US &amp; Canada: {horse.starts} starts · {horse.wins} wins · {horse.places} top 3
            </p>
          )
        ) : null}
        {card?.form ? <p className="hp-facts">Form {card.form}</p> : null}
        <div className="hp-actions">
          <Link className="hp-open" to={pageHref}>
            Open horse page
          </Link>
          {extra}
        </div>
      </header>

      <dl className="hp-stats" aria-label="Career figures">
        <div><dt>Starts</dt><dd>{stats.starts}</dd></div>
        <div><dt>Wins</dt><dd>{stats.wins}</dd></div>
        <div><dt>Top 3</dt><dd>{stats.places}</dd></div>
        <div><dt>Earnings</dt><dd>{stats.earnings}</dd></div>
      </dl>
      <p className="hp-note">{history ? logLabel(past.length) : loading ? "Checking stored races…" : "Stayblz race log: Not on file"}</p>

      <section className="hp-section" aria-labelledby="hp-pedigree">
        <h3 id="hp-pedigree">Pedigree</h3>
        <dl className="hp-grid">
          <div><dt>Sire</dt><dd>{fact(sire)}</dd></div>
          <div><dt>Dam</dt><dd>{fact(dam)}</dd></div>
          <div><dt>Dam sire</dt><dd>{fact(damSire)}</dd></div>
          <div><dt>Further generations</dt><dd>Not on file</dd></div>
        </dl>
        <p className="hp-note">
          Pedigree catalog pages are not released. Open the horse page for the pedigree Stayblz already shows.
        </p>
      </section>

      <section className="hp-section" aria-labelledby="hp-people">
        <h3 id="hp-people">Connections</h3>
        <dl className="hp-grid">
          <div><dt>Owner</dt><dd>{fact(owner)}</dd></div>
          <div><dt>Breeder</dt><dd>{fact(breeder)}</dd></div>
          <div><dt>Trainer</dt><dd>{fact(trainer)}</dd></div>
          <div><dt>Jockey</dt><dd>{fact(jockey)}</dd></div>
        </dl>
      </section>

      <section className="hp-section" aria-labelledby="hp-claim">
        <h3 id="hp-claim">Claiming value and sales</h3>
        <dl className="hp-grid">
          <div><dt>Claiming value</dt><dd>{fact(claim?.claimingPrice)}</dd></div>
          <div><dt>Claim record</dt><dd>{fact(claim?.record)}</dd></div>
          <div><dt>Sale history</dt><dd>{fact(claim?.sales)}</dd></div>
          <div><dt>Sex</dt><dd>{fact(claim?.sex || share?.sex || card?.sex)}</dd></div>
        </dl>
      </section>

      <section className="hp-section" aria-labelledby="hp-upcoming">
        <h3 id="hp-upcoming">Upcoming entries</h3>
        {upcoming || entered.length || horse?.nextEntry ? (
          <ul className="hp-races">
            {upcoming ? (
              <li className="hp-race">
                <p className="hp-race-when">
                  {[upcoming.date ? shortDay(upcoming.date) : "", upcoming.track, upcoming.raceNumber != null ? `Race ${upcoming.raceNumber}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p>{[upcoming.status, upcoming.distance, upcoming.surface, upcoming.post].filter(Boolean).join(" · ")}</p>
              </li>
            ) : null}
            {!upcoming && horse?.nextEntry ? (
              <li className="hp-race">
                <p className="hp-race-when">
                  {[shortDay(horse.nextEntry.date), horse.nextEntry.track ?? horse.nextEntry.slug, horse.nextEntry.raceNumber != null ? `Race ${horse.nextEntry.raceNumber}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p>Entered</p>
              </li>
            ) : null}
            {entered
              .filter((race) => !upcoming || race.date !== upcoming.date || race.raceNumber !== upcoming.raceNumber)
              .map((race) => (
                <li className="hp-race" key={race.id}>
                  <p className="hp-race-when">
                    {[race.date ? shortDay(race.date) : "", race.track, race.raceNumber != null ? `Race ${race.raceNumber}` : ""].filter(Boolean).join(" · ")}
                  </p>
                  <p>Entered</p>
                </li>
              ))}
          </ul>
        ) : (
          <p className="hp-note">{loading ? "Checking entries…" : "Upcoming entries: Not on file"}</p>
        )}
      </section>

      <section className="hp-section" aria-labelledby="hp-history">
        <h3 id="hp-history">Race history</h3>
        {history?.videoCoverageNote ? <p className="hp-note">{history.videoCoverageNote}</p> : null}
        {loading && !history ? <p className="hp-note" role="status">Checking stored races…</p> : null}
        {!loading && past.length === 0 ? <p className="hp-note">Past races: Not on file</p> : null}
        {past.length ? (
          <ol className="hp-races">
            {past.map((race) => (
              <li className="hp-race" key={race.id}>
                <p className="hp-race-when">
                  {[race.date ? shortDay(race.date) : "Date not on file", race.track, race.raceNumber != null ? `Race ${race.raceNumber}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p>
                  {[finishLabel(race), race.distance, race.surface, race.raceClass].filter(Boolean).join(" · ")}
                </p>
                <p>
                  {[race.jockey && `Jockey ${race.jockey}`, race.trainer && `Trainer ${race.trainer}`].filter(Boolean).join(" · ") || "Jockey and trainer: Not on file"}
                </p>
                {race.video ? (
                  playing === race.id ? (
                    <div className="hp-player">
                      <iframe
                        src={race.video.embedUrl}
                        title={race.video.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                      <button type="button" className="hp-quiet" onClick={() => setPlaying(null)}>
                        Close video
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="hp-thumb" onClick={() => setPlaying(race.id)} aria-label={`Play ${race.video.badge}`}>
                      <img src={race.video.thumbnailUrl} alt="" />
                      <span>{race.video.badge}</span>
                    </button>
                  )
                ) : (
                  <p className="hp-note">Replay: Not on file</p>
                )}
              </li>
            ))}
          </ol>
        ) : null}
      </section>

      {windowStarts.length ? (
        <section className="hp-section" aria-labelledby="hp-window">
          <h3 id="hp-window">Starts and entries</h3>
          <Table
            head={["Date", "Track", "Race", "Fin", "Jockey", "Trainer"]}
            rows={windowStarts.map((start, index) => windowRow(start, index, onRace))}
          />
        </section>
      ) : null}

      <section className="hp-section" aria-labelledby="hp-workouts">
        <h3 id="hp-workouts">Workouts</h3>
        {profile?.workouts.length ? (
          <ul className="hp-races">
            {profile.workouts.map((workout, index) => (
              <li className="hp-race" key={`${workout.date}-${workout.track}-${index}`}>
                <p className="hp-race-when">{[workout.date ? shortDay(workout.date) : "", workout.track].filter(Boolean).join(" · ") || "Workout"}</p>
                <p>{[workout.distance, workout.time, workout.note].filter(Boolean).join(" · ") || "Details: Not on file"}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hp-note">{loading ? "Checking workouts…" : "Workouts: Not on file"}</p>
        )}
      </section>

      <section className="hp-section" aria-labelledby="hp-career">
        <h3 id="hp-career">FormFav career</h3>
        <Career name={horse?.name ?? name} code={horse?.code ?? code} />
      </section>
    </div>
  );
}

function windowRow(start: HorseStart, index: number, onRace: (where: RaceWhere) => void) {
  const where = whereOf(start);
  return {
    key: `${start.date}-${start.slug}-${start.raceNumber}-${index}`,
    scratched: start.scratched,
    cells: [
      shortDay(start.date),
      start.track ?? start.slug,
      where ? (
        <button type="button" className="cm-link" onClick={() => onRace(where)}>
          R{start.raceNumber}
          {clock(start.startTime) ? ` · ${clock(start.startTime)}` : ""}
        </button>
      ) : (
        "—"
      ),
      start.scratched ? "SCR" : start.status === "final" ? (start.position ? ordinal(start.position) : "—") : start.status === "abandoned" ? "Off" : "Entered",
      start.jockey ?? "—",
      start.trainer ?? "—",
    ],
  };
}
