import { useEffect, useState } from "react";
import AiLaunch from "../../ai/AiLaunch";
import SaddleTowel from "../SaddleTowel";
import { formFav, type HorseDetail as RaceHorse, type HorseStart, type IndexCode, type RaceDetail, type RaceWhere } from "../stayblz-data/formfavApi";
import { savedRacingNote, savedRacingWarns } from "../stayblz-data/formfavUi";
import { readRunnerCard } from "../stayblz-data/runnerSheet";
import { racingAgeYears } from "../../share/racingAge";
import {
  NOT_ON_FILE,
  ageSexLabel,
  angleTags,
  asRunner,
  careerRecord,
  distanceLabel,
  earningsLabel,
  findRunner,
  formLabel,
  horseCode,
  modelLine,
  moneyLine,
  morningLine,
  onFile,
  pedigreeLine,
  postTimeLabel,
  predictionFor,
  raceDayLabel,
  raceSurface,
  whereFromEntry,
  type NextEntry,
} from "./enteredNext";
import "../stayblz-data/stayblz-data.css";

export default function EnteredNextCard({
  horseName,
  formfavName,
  next,
  raceHorse,
  history,
  fallback,
  onRace,
  onHorse,
}: {
  horseName: string;
  formfavName?: string | null;
  next: NextEntry;
  raceHorse: RaceHorse | null;
  history?: HorseStart[];
  fallback: { sire: string; dam: string; sex: string; foaledYear: number | null; trainer: string; jockey: string | null };
  onRace: (where: RaceWhere) => void;
  onHorse: (horse: { name: string; code: IndexCode }) => void;
}) {
  const where = whereFromEntry(next, history);
  const [detail, setDetail] = useState<RaceDetail | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const names = [horseName, formfavName, raceHorse?.name].filter((name): name is string => !!name?.trim());

  useEffect(() => {
    if (!where) {
      setDetail(null);
      setError("");
      return;
    }
    const ctrl = new AbortController();
    setError("");
    setDetail(null);
    formFav
      .race(where, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) setDetail(data);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "This race card couldn't be loaded.");
      });
    return () => ctrl.abort();
  }, [where?.date, where?.code, where?.tz, where?.track, where?.race, where?.country, attempt]);

  const form = detail?.form ?? null;
  const watched = form ? findRunner(form.runners, names) : null;
  const card = watched ? readRunnerCard(watched) : null;
  const runner = watched ? asRunner(watched) : null;
  const money = moneyLine(form);
  const surface = form ? raceSurface(form) : null;
  const distance = distanceLabel(form?.distance ?? null);
  const post = postTimeLabel(form?.startTime ?? next.startTime);
  const day = raceDayLabel(form?.date ?? next.date);
  const track = form?.track || next.track || next.slug;
  const raceNumber = form?.raceNumber ?? next.raceNumber;
  const raceName = form?.raceName || form?.raceClass || null;
  const code = horseCode(where?.code ?? next.code);
  const ageFromYear = fallback.foaledYear ? racingAgeYears(fallback.foaledYear) : null;
  const snapshotAge = ageSexLabel(card?.age ?? runner?.age ?? ageFromYear, card?.sex ?? runner?.sex ?? fallback.sex);
  const snapshotPed = pedigreeLine(card?.sire ?? runner?.sire ?? fallback.sire, card?.dam ?? runner?.dam ?? fallback.dam, card?.damSire ?? runner?.damSire);
  const snapshotCareer = careerRecord(runner?.stats ?? null);
  const snapshotEarnings = earningsLabel(runner?.careerPrizeMoney ?? null);
  const snapshotForm = formLabel(card?.form ?? null, runner?.last20Starts ?? null);
  const pred = predictionFor(detail?.predictions, names, card?.number ?? runner?.number ?? null);
  const projection = modelLine(pred);
  const tags = watched ? angleTags(watched) : [];
  const program = card?.number ?? runner?.number ?? null;
  const postPos = card?.post ?? (runner?.barrier != null ? String(runner.barrier) : null);
  const jockey = card?.jockey ?? runner?.jockey ?? raceHorse?.jockey ?? fallback.jockey;
  const trainer = card?.trainer ?? runner?.trainer ?? raceHorse?.trainer ?? fallback.trainer;
  const ml = watched ? morningLine(watched) : null;
  const loading = !!where && !detail && !error;

  const openHorse = (name: string | null) => {
    if (!name || !code) return;
    onHorse({ name, code });
  };

  return (
    <section className="vs-entered gx-glass" aria-labelledby="vs-entered-title">
      <header className="vs-entered-head">
        <p className="vs-entered-kicker">Entered next</p>
        <h3 id="vs-entered-title">
          {track}
          {raceNumber != null ? ` · Race ${raceNumber}` : ""}
        </h3>
        <p className="vs-entered-when">{[day, post].filter(Boolean).join(" · ") || "Post time not on file"}</p>
        {raceName ? <p className="vs-entered-class">{raceName}</p> : null}
      </header>

      <dl className="vs-entered-facts">
        <Fact label="Distance" value={distance} />
        <Fact label="Surface" value={surface} missing="Surface not on file" />
        <Fact label="Purse" value={money.purse} />
        {money.claim ? <Fact label="Claiming" value={money.claim} /> : null}
        {form?.condition ? <Fact label="Condition" value={form.condition} /> : null}
      </dl>

      <div className="vs-entered-entry">
        <p className="vs-entered-kicker">This entry</p>
        <div className="vs-entered-badge">
          <SaddleTowel program={program} />
          <dl className="vs-entered-facts">
            <Fact label="Program" value={program != null ? String(program) : null} />
            <Fact label="Post" value={postPos} />
            <Fact label="Jockey" value={jockey} />
            <Fact label="Trainer" value={trainer} />
            <Fact label="Morning line" value={ml} />
          </dl>
        </div>
      </div>

      <div className="vs-entered-snap">
        <p className="vs-entered-kicker">Horse snapshot</p>
        <dl className="vs-entered-facts">
          <Fact label="Age / sex" value={snapshotAge} />
          <Fact label="Pedigree" value={snapshotPed} />
          <Fact label="Career" value={snapshotCareer} />
          <Fact label="Earnings" value={snapshotEarnings} />
          <Fact label="Recent form" value={snapshotForm} />
          <Fact label="Stayblz model" value={projection} />
        </dl>
        {tags.length ? (
          <ul className="vs-entered-tags">
            {tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {savedRacingNote(detail) ? (
        <p className={`sd-saved gx-glass${savedRacingWarns(detail) ? " is-warn" : ""}`} role="status">
          {savedRacingNote(detail)}
        </p>
      ) : null}

      <div className="vs-entered-field">
        <p className="vs-entered-kicker">Who he's running against</p>
        {loading ? (
          <p className="vs-muted" aria-busy="true">
            Loading the race card…
          </p>
        ) : error ? (
          <p className="form-error" role="alert">
            {error}{" "}
            <button type="button" className="vs-link" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </p>
        ) : !where ? (
          <p className="vs-muted">The full race card is not on file for this entry yet.</p>
        ) : form?.runners.length ? (
          <ul className="vs-entered-runners">
            {form.runners.map((raw, index) => {
              const row = readRunnerCard(raw);
              const extra = asRunner(raw);
              const watchedRow = names.some((name) => row.name && name.trim().toLowerCase() === row.name.trim().toLowerCase());
              const rowMl = morningLine(raw);
              const rowForm = formLabel(row.form, extra.last20Starts ?? null);
              const rowEarn = earningsLabel(extra.careerPrizeMoney ?? null);
              const clickable = !!(row.name && code);
              return (
                <li
                  key={`${row.number}-${row.name}-${index}`}
                  className={`vs-entered-runner${watchedRow ? " is-watched" : ""}${row.scratched ? " is-scratched" : ""}`}
                >
                  <SaddleTowel program={row.number} />
                  <div className="vs-entered-runner-main">
                    {clickable ? (
                      <button type="button" className="vs-entered-horse" onClick={() => openHorse(row.name)}>
                        {row.name}
                      </button>
                    ) : (
                      <strong>{row.name ?? "Unnamed runner"}</strong>
                    )}
                    {watchedRow ? <span className="vs-entered-you">This horse</span> : null}
                    {row.scratched ? <span className="vs-entered-scr">Scratched</span> : null}
                    <p>{[row.jockey, row.trainer].filter(Boolean).join(" · ") || NOT_ON_FILE}</p>
                    <p className="vs-entered-runner-meta">
                      {[ageSexLabel(row.age, row.sex) ?? NOT_ON_FILE, rowForm ?? NOT_ON_FILE, rowEarn ?? NOT_ON_FILE].join(" · ")}
                    </p>
                  </div>
                  <span className="vs-entered-ml">{rowMl ?? NOT_ON_FILE}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="vs-muted">No runners are listed on this race card yet.</p>
        )}
      </div>

      <div className="vs-entered-actions">
        <button type="button" className="vs-btn vs-btn-primary vs-entered-cta" disabled={!where} onClick={() => where && onRace(where)}>
          Full Race Card
        </button>
        {where ? (
          <AiLaunch
            tool="race-briefing"
            label="AI Race Briefing"
            prefill={{
              horse: horseName,
              race: form?.raceName ?? "",
              raceNumber: String(where.race),
              track: form?.track ?? next.track ?? "",
              date: where.date,
              distance: form?.distance ?? "",
              raceClass: form?.raceClass ?? "",
              surface: surface ?? "",
              runners: form?.numberOfRunners != null ? String(form.numberOfRunners) : "",
              source: "virtual-stayblz",
            }}
          />
        ) : null}
      </div>
    </section>
  );
}

function Fact({ label, value, missing = NOT_ON_FILE }: { label: string; value: string | null | undefined; missing?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{onFile(value) === NOT_ON_FILE ? missing : value}</dd>
    </div>
  );
}
