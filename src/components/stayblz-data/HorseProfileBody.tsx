import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { dateLabel, ordinal } from "../racing/format";
import {
  enteredRaces,
  finishField,
  logLabel,
  startsLogNote,
  careerStartCount,
  openUpcoming,
  fullerPersonName,
  pastRaces,
  raceHasResult,
  careerSourceLabel,
  resolveHeaderStats,
  resolveStoredCareerRecord,
  splitsFromRaces,
  displaySurfaceName,
  type HorseHistoryEntry,
  type HorseHistoryRace,
} from "../../share/horseHistory";
import { isTrackGoing } from "./conditionSplits";
import { horseSharePath, loadHorsePublicProfile, loadRaceCardFacts, type HorsePublicProfile } from "../../share/horseProfile";
import { mergeFacts } from "../../share/horseCardFacts";
import { displayDistance, displaySex, formatSales, registeredPedigreeName, resolveBreed } from "../../share/horseDisplay";
import { racingAgeText } from "../../share/racingAge";
import { formatPersonName } from "../../share/personName";
import { zoneDateInput } from "../../appTime";
import { RateSplit, pct } from "./formfavUi";
import type { HorseDetail, HorseStart, IndexCode, RaceWhere } from "./formfavApi";
import { Career } from "./CareerLookup";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import { Table, clock, countWord } from "./formfavUi";
import { morningLineLabel } from "./runnerSheet";
import type { HorseCardFacts } from "../../share/horseCardFacts";
import HorseCatalogLink from "../../share/HorseCatalogLink";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import "./horse-profile.css";

export type { HorseCardFacts };

const whereOf = (s: HorseStart): RaceWhere | null =>
  s.raceNumber === null ? null : { date: s.date, code: s.code, tz: s.timezone, track: s.slug, race: s.raceNumber, country: s.country };

const shortDay = (iso: string) => (iso ? dateLabel(iso, "short") : "");

function known(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function distanceLabel(value: string | null | undefined): string {
  const raw = known(value);
  if (!raw) return "";
  return `Distance ${displayDistance(raw) || raw}`;
}

function postLabel(value: string | null | undefined): string {
  const raw = known(value);
  if (!raw) return "";
  const timed = clock(raw);
  return timed ? `Post ${timed}` : raw.toLowerCase().startsWith("post") ? raw : `Post ${raw}`;
}

function finishLabel(race: HorseHistoryRace): string {
  if (race.status === "scratched") return "Scratched";
  if (race.status === "entered") return "Entered";
  const field = finishField(race);
  if (field) return field;
  if (race.finish != null) return ordinal(race.finish);
  return "";
}

function FactGrid({ items }: { items: Array<[string, string]> }) {
  const shown = items.filter(([, value]) => value);
  if (!shown.length) return null;
  return (
    <dl className="hp-grid">
      {shown.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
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
  const [raceFacts, setRaceFacts] = useState<HorseCardFacts | null>(card ?? null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setProfile(null);
    setRaceFacts(card ?? null);
    loadHorsePublicProfile(code, name, horse?.trainer ?? card?.trainer, controller.signal)
      .then(async (next) => {
        if (controller.signal.aborted) return;
        setProfile(next);
        const facts = await loadRaceCardFacts(code, name, horse, next.history, card, controller.signal);
        if (!controller.signal.aborted) {
          setRaceFacts(facts);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setProfile({ history: null, historyFailed: true, share: null, claim: null, workouts: [] });
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [attempt, card, code, horse, name]);

  const share = profile?.share;
  const claim = profile?.claim;
  const history = profile?.history ?? null;
  const facts = { ...mergeFacts(card, raceFacts), raceDate: raceFacts?.raceDate || card?.raceDate || null };
  const sire = registeredPedigreeName(known(claim?.sire), known(facts.sire), known(share?.sire));
  const dam = registeredPedigreeName(known(claim?.dam), known(facts.dam), known(share?.dam));
  const damSire = registeredPedigreeName(known(claim?.damSire), known(facts.damSire), known(share?.damSire));
  const trainer = known(horse?.trainer) || known(facts.trainer) || known(share?.trainer);
  const jockey = known(horse?.jockey) || known(facts.jockey);
  const owner = known(facts.owner);
  const breeder = known(facts.breeder);
  const form = known(facts.form);
  const morning = facts.morningLine ? morningLineLabel(facts.morningLine) : "";
  const horseStats = {
    starts: horse?.archive?.starts ?? horse?.starts ?? null,
    wins: horse?.archive?.wins ?? horse?.wins ?? null,
    places: horse?.archive?.places ?? horse?.places ?? null,
    earnings: null,
    statsWindow: (horse?.archive ? "career" : horse ? "30-day" : "none") as "career" | "30-day" | "none",
    careerStats: history?.careerStats ?? null,
  };
  const stats = resolveHeaderStats(horseStats, history, claim?.career ?? null, { preferLoadedHistory: true });
  const stored = resolveStoredCareerRecord(horseStats, history, claim?.career ?? null, { preferLoadedHistory: true });
  const sheetCareer =
    stored.starts != null && stored.wins != null && stored.places != null && stored.shows != null
      ? { starts: stored.starts, wins: stored.wins, seconds: stored.places, thirds: stored.shows }
      : null;
  const past = pastRaces(history);
  const upcoming = openUpcoming(history);
  const entered = enteredRaces(history);
  const raceDistance = known(facts.distance) || known(upcoming?.distance) || known(entered[0]?.distance) || known(past[0]?.distance);
  const breed = resolveBreed({
    code,
    storedBreed: known(share?.breed),
    distance: raceDistance,
    raceClass: known(facts.raceClass) || known(entered[0] ? history?.races.find((race) => race.id === entered[0].id)?.raceClass : "") || known(past[0]?.raceClass),
    conditions: known(facts.condition),
    track: known(facts.track) || known(upcoming?.track) || known(past[0]?.track),
    sire,
  });
  const pageHref = horseSharePath(code, horse?.name ?? name, trainer, { breed, sire, dam, damSire });
  const windowStarts = horse?.history ?? [];
  const jockeyNames = [...past.map((race) => race.jockey), ...windowStarts.map((start) => start.jockey ?? ""), jockey].filter(Boolean);
  const sex = displaySex(known(share?.sex) || known(claim?.sex) || known(facts.sex));
  const foaled = known(history?.profile?.foaled) || known(history?.foaled);
  const identity = [sex, racingAgeText(foaled, known(share?.age) || known(claim?.age) || known(facts.age)), known(share?.color)]
    .filter(Boolean)
    .join(" · ");
  const today = zoneDateInput();
  const stillAhead = (date: string | null | undefined) => {
    const day = (date ?? "").slice(0, 10);
    return !day || day >= today;
  };
  const cardRaceOpen = Boolean(facts.raceNumber) && stillAhead(facts.raceDate) && !raceHasResult(history, facts.raceDate, facts.track, facts.raceNumber);
  const nextEntryOpen =
    Boolean(horse?.nextEntry) &&
    stillAhead(horse?.nextEntry?.date) &&
    !raceHasResult(history, horse?.nextEntry?.date, horse?.nextEntry?.track ?? horse?.nextEntry?.slug, horse?.nextEntry?.raceNumber ?? null);
  const statsKnown = [stats.starts, stats.wins, stats.places, stats.earnings].some((value) => value !== "Not on file");
  const pedigreeKnown = Boolean(sire || dam || damSire);
  const connectionsKnown = Boolean(owner || breeder || trainer || jockey);
  const claimKnown = Boolean(claim?.claimingPrice || claim?.record || claim?.sales);

  return (
    <div className="hp-body">
      <header className="hp-head">
        <p className="hp-kicker">{breed ? `${breed} · Race data` : "Race data"}</p>
        <h2>{horse?.name ?? name}</h2>
        <HorsePedigreeLine horse={{ sire, dam, damSire }} wrap />
        {identity ? <p className="hp-facts">{identity}</p> : null}
        {form ? <p className="hp-facts">Form {form}</p> : null}
        {morning && morning !== "—" ? <p className="hp-facts">Morning line {morning}</p> : null}
        {horse ? (
          horse.inWindow === false ? (
            <p className="hp-facts">
              Not raced in the US or Canada in the last 30 days
              {horse.lastStart ? ` · last raced ${shortDay(horse.lastStart.date)}` : ""}
            </p>
          ) : (
            <p className="hp-facts">
              {horse.starts > 0
                ? `Last 30 days in the US & Canada: ${countWord(horse.starts, "start", "starts")} · ${countWord(horse.wins, "win", "wins")} · ${horse.places} top 3`
                : "No runs in the last 30 days"}
            </p>
          )
        ) : null}
        <div className="hp-actions">
          <Link className="hp-open" to={pageHref}>
            Open horse page
          </Link>
          <HorseCatalogLink name={horse?.name ?? name} className="hp-quiet" />
          {extra}
        </div>
      </header>

      {statsKnown ? (
        <>
          {history?.careerStats || claim?.career ? <p className="hp-note">Career</p> : null}
          <dl className="hp-stats" aria-label={history?.careerStats || claim?.career ? "Career figures" : "Race figures"}>
          {stats.starts !== "Not on file" ? <div><dt>Starts</dt><dd>{stats.starts}</dd></div> : null}
          {stats.wins !== "Not on file" ? <div><dt>Wins</dt><dd>{stats.wins}</dd></div> : null}
          {stats.places !== "Not on file" ? <div><dt>Top 3</dt><dd>{stats.places}</dd></div> : null}
          {stats.earnings !== "Not on file" ? <div><dt>Earnings</dt><dd>{stats.earnings}</dd></div> : null}
          </dl>
        </>
      ) : null}
      {careerSourceLabel(stats.source, past.length, stats.starts) ? <p className="hp-note">{careerSourceLabel(stats.source, past.length, stats.starts)}</p> : null}
      {logLabel(past.length) ? <p className="hp-note">{logLabel(past.length)}</p> : loading && !history ? <p className="hp-note">Checking stored races…</p> : null}
      {history && startsLogNote(stats.starts, careerStartCount(history)) ? <p className="hp-note">{startsLogNote(stats.starts, careerStartCount(history))}</p> : null}

      {pedigreeKnown ? (
        <section className="hp-section" aria-labelledby="hp-pedigree">
          <h3 id="hp-pedigree">Pedigree</h3>
          <FactGrid items={[["Sire", sire], ["Dam", dam], ["Dam sire", damSire]]} />
        </section>
      ) : null}

      {connectionsKnown ? (
        <section className="hp-section" aria-labelledby="hp-people">
          <h3 id="hp-people">Connections</h3>
          <FactGrid items={[["Owner", owner], ["Breeder", breeder], ["Trainer", trainer], ["Jockey", jockey]]} />
        </section>
      ) : null}

      {claimKnown ? (
        <section className="hp-section" aria-labelledby="hp-claim">
          <h3 id="hp-claim">Claiming value and sales</h3>
          <FactGrid
            items={[
              ["Claiming value", known(claim?.claimingPrice)],
              ["Claim record", known(claim?.record)],
              ["Sale history", formatSales(known(claim?.sales))],
            ]}
          />
        </section>
      ) : null}

      <section className="hp-section" aria-labelledby="hp-upcoming">
        <h3 id="hp-upcoming">Upcoming entries</h3>
        {upcoming || entered.length || nextEntryOpen || cardRaceOpen ? (
          <ul className="hp-races">
            {upcoming ? <EntryRow entry={upcoming} facts={facts} onRace={onRace} code={code} /> : null}
            {!upcoming && nextEntryOpen && horse?.nextEntry ? (
              <EntryRow
                entry={{
                  status: "Entered",
                  date: horse.nextEntry.date,
                  track: horse.nextEntry.track ?? horse.nextEntry.slug,
                  raceNumber: horse.nextEntry.raceNumber,
                  distance: facts.distance ?? "",
                  surface: "",
                  post: horse.nextEntry.startTime ?? facts.post ?? "",
                  jockey: jockey,
                  trainer: trainer,
                }}
                facts={facts}
                onRace={onRace}
                code={code}
                where={{
                  date: horse.nextEntry.date,
                  code,
                  tz: horse.nextEntry.timezone,
                  track: horse.nextEntry.slug,
                  race: horse.nextEntry.raceNumber ?? 0,
                  country: horse.nextEntry.country,
                }}
              />
            ) : null}
            {!upcoming && !nextEntryOpen && cardRaceOpen ? (
              <EntryRow
                entry={{
                  status: "Entered",
                  date: facts.raceDate ?? "",
                  track: facts.track ?? "",
                  raceNumber: facts.raceNumber ?? null,
                  distance: facts.distance ?? "",
                  surface: "",
                  post: facts.post ?? "",
                  jockey,
                  trainer,
                }}
                facts={facts}
                onRace={onRace}
                code={code}
              />
            ) : null}
            {entered
              .filter((race) => !upcoming || race.date !== upcoming.date || race.raceNumber !== upcoming.raceNumber)
              .map((race) => (
                <EntryRow
                  key={race.id}
                  entry={{
                    status: "Entered",
                    date: race.date,
                    track: race.track,
                    raceNumber: race.raceNumber,
                    distance: race.distance,
                    surface: race.surface,
                    post: facts.post ?? "",
                    jockey: race.jockey || jockey,
                    trainer: race.trainer || trainer,
                  }}
                  facts={facts}
                  onRace={onRace}
                  code={code}
                />
              ))}
          </ul>
        ) : (
          loading ? <StayblzBriefLoader compact compactLabel="Checking entries…" /> : <p className="hp-note">No upcoming entry on file</p>
        )}
      </section>

      <section className="hp-section" aria-labelledby="hp-history">
        <h3 id="hp-history">Race history</h3>
        {loading && !history ? <StayblzBriefLoader compact compactLabel="Checking stored races…" /> : null}
        {!loading && past.length === 0 ? <p className="hp-note">No past races on file yet.</p> : null}
        {past.length ? (
          <ol className="hp-races">
            {past.map((race) => (
              <li className="hp-race" key={race.id}>
                <p className="hp-race-when">
                  {[race.date ? shortDay(race.date) : "", race.track].filter(Boolean).join(" · ")}
                  {race.raceNumber != null ? <> · <span className="hp-nowrap">Race {race.raceNumber}</span></> : null}
                </p>
                <p>{[finishLabel(race), distanceLabel(race.distance), displaySurfaceName(race.surface), race.raceClass].filter(Boolean).join(" · ")}</p>
                {race.jockey || race.trainer ? (
                  <p>
                    {race.jockey ? <span className="hp-nowrap">Jockey {formatPersonName(fullerPersonName(race.jockey, jockeyNames))}</span> : null}
                    {race.jockey && race.trainer ? " · " : null}
                    {race.trainer ? <span className="hp-nowrap">Trainer {race.trainer}</span> : null}
                  </p>
                ) : null}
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
                  <p className="hp-note">No replay available</p>
                )}
              </li>
            ))}
          </ol>
        ) : null}
      </section>

      {windowStarts.length ? (
        <section className="hp-section" aria-labelledby="hp-window">
          <h3 id="hp-window">Starts and entries</h3>
          <ul className="hp-start-cards">
            {windowStarts.map((start, index) => (
              <StartCard key={`${start.date}-${start.slug}-${start.raceNumber}-${index}`} start={start} onRace={onRace} jockeyNames={jockeyNames} />
            ))}
          </ul>
          <div className="hp-start-table">
            <Table
              head={["Date", "Track", "Race", "Fin", "Jockey", "Trainer"]}
              rows={windowStarts.map((start, index) => windowRow(start, index, onRace, jockeyNames))}
            />
          </div>
        </section>
      ) : null}

      {profile?.workouts.length ? (
        <section className="hp-section" aria-labelledby="hp-workouts">
          <h3 id="hp-workouts">Workouts</h3>
          <ul className="hp-races">
            {profile.workouts.map((workout, index) => (
              <li className="hp-race" key={`${workout.date}-${workout.track}-${index}`}>
                <p className="hp-race-when">{[workout.date ? shortDay(workout.date) : "", workout.track].filter(Boolean).join(" · ") || "Workout"}</p>
                <p>{[distanceLabel(workout.distance), workout.time, workout.note].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <CareerRecord
        name={horse?.name ?? name}
        code={horse?.code ?? code}
        sheetCareer={sheetCareer}
        loading={loading}
        historyFailed={!!profile?.historyFailed}
        races={past}
        jockeyNames={jockeyNames}
        onRetry={() => setAttempt((n) => n + 1)}
      />
    </div>
  );
}

function CareerRecord({
  name,
  code,
  sheetCareer,
  loading,
  historyFailed,
  races,
  jockeyNames,
  onRetry,
}: {
  name: string;
  code: IndexCode;
  sheetCareer: { starts: number; wins: number; seconds: number; thirds: number } | null;
  loading: boolean;
  historyFailed: boolean;
  races: HorseHistoryRace[];
  jockeyNames: string[];
  onRetry: () => void;
}) {
  const [found, setFound] = useState(false);
  const splits = splitsFromRaces(races, jockeyNames);
  const splitBlock = (label: string, rows: typeof splits.distances) =>
    rows.length ? (
      <>
        <h3>{label}</h3>
        <RateSplit
          label={label === "Distances" ? "Distance" : label === "Tracks" ? "Track" : label === "Jockeys" ? "Jockey" : "Condition"}
          rows={rows.map((row, i) => ({
            key: `${row.label}-${i}`,
            name: row.label,
            cells: [row.starts, row.wins, pct(row.winRate), pct(row.placeRate)],
            counts: [row.starts, row.wins],
          }))}
        />
      </>
    ) : null;
  return (
    <section className="hp-section" aria-labelledby="hp-career">
      <h3 id="hp-career">Career record</h3>
      {loading ? <StayblzBriefLoader compact compactLabel="Loading career splits…" /> : null}
      {!loading && historyFailed ? (
        <p className="cm-error" role="alert">
          Career splits couldn't be loaded.{" "}
          <button type="button" className="cm-link" onClick={onRetry}>
            Try again
          </button>
        </p>
      ) : null}
      {!loading && !historyFailed ? (
        <>
          {splitBlock("Distances", splits.distances) ?? <p className="hp-note">Not enough data.</p>}
          {splitBlock("Tracks", splits.tracks)}
          {splitBlock("Track conditions", splits.conditions.filter((row) => isTrackGoing(row.label)))}
          {splitBlock("Race conditions", splits.conditions.filter((row) => !isTrackGoing(row.label)))}
          {splitBlock("Jockeys", splits.jockeys)}
        </>
      ) : null}
      <div hidden={!found} className={found ? "hp-section" : undefined}>
        {!loading && !historyFailed ? <Career name={name} code={code} hideEmpty hideSplits onFound={setFound} sheetCareer={sheetCareer} /> : null}
      </div>
    </section>
  );
}

function EntryRow({
  entry,
  facts,
  onRace,
  code,
  where,
}: {
  entry: HorseHistoryEntry;
  facts: HorseCardFacts;
  onRace: (where: RaceWhere) => void;
  code: IndexCode;
  where?: RaceWhere | null;
}) {
  const raceWhere =
    where && where.race
      ? where
      : facts.slug && facts.raceDate && facts.raceNumber
        ? {
            date: facts.raceDate,
            code,
            tz: facts.timezone || "America/Los_Angeles",
            track: facts.slug,
            race: facts.raceNumber,
            country: facts.country || "us",
          }
        : null;
  const raceLabel = entry.raceNumber != null ? `Race ${entry.raceNumber}` : "";
  const distance = distanceLabel(entry.distance || facts.distance);
  const meta = [entry.status, postLabel(entry.post || facts.post), displaySurfaceName(entry.surface)].filter(Boolean);
  return (
    <li className="hp-race">
      <p className="hp-race-when">
        {[entry.date ? shortDay(entry.date) : "", entry.track].filter(Boolean).join(" · ")}
        {raceLabel ? <> · <span className="hp-nowrap">{raceLabel}</span></> : null}
      </p>
      {meta.length || distance ? (
        <p>
          {meta.join(" · ")}
          {distance ? <>{meta.length ? " · " : ""}<span className="hp-nowrap">{distance}</span></> : null}
        </p>
      ) : null}
      {raceWhere ? (
        <button type="button" className="hp-quiet" onClick={() => onRace(raceWhere)}>
          Open race
        </button>
      ) : null}
    </li>
  );
}

function startFinish(start: HorseStart): string {
  if (start.scratched) return "SCR";
  if (start.status === "final") return start.position ? ordinal(start.position) : "—";
  if (start.status === "abandoned") return "Off";
  return "Entered";
}

function StartCard({ start, onRace, jockeyNames }: { start: HorseStart; onRace: (where: RaceWhere) => void; jockeyNames: string[] }) {
  const where = whereOf(start);
  const post = clock(start.startTime);
  const finish = startFinish(start);
  return (
    <li className={`hp-start${start.scratched ? " is-scratched" : ""}`}>
      <div className="hp-start-top">
        <p className="hp-start-when">
          {[start.date ? shortDay(start.date) : "", start.track ?? start.slug].filter(Boolean).join(" · ")}
        </p>
        <span className={`hp-start-fin${finish === "Entered" ? " is-entered" : ""}`}>{finish}</span>
      </div>
      {where ? (
        <button type="button" className="cm-link hp-start-race" onClick={() => onRace(where)}>
          R{start.raceNumber}
          {post ? ` · ${post}` : ""}
        </button>
      ) : null}
      {start.jockey ? <p>Jockey {fullerPersonName(start.jockey, jockeyNames)}</p> : null}
      {start.trainer ? <p>Trainer {start.trainer}</p> : null}
    </li>
  );
}

function windowRow(start: HorseStart, index: number, onRace: (where: RaceWhere) => void, jockeyNames: string[]) {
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
      startFinish(start),
      start.jockey ? fullerPersonName(start.jockey, jockeyNames) : "—",
      start.trainer ?? "—",
    ],
  };
}
