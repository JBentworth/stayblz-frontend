import { useState } from "react";
import { dateLabel } from "../racing/format";
import { DetailShell, DetailState, useDetail } from "./detail";
import { formFav, type IndexCode, type PersonRow, type RaceCode, type RaceWhere } from "./formfavApi";
import { RaceMoneyPills, RunnerClaimTag } from "./RaceMoneyPills";
import { claimRunner, positiveAmount, raceMoneyView, readRaceMoney } from "./raceMoney";
import { Bar, Facts, Table, clock, label, n, pct, rateCols, savedRacingNote, savedRacingWarns, text, type StatsTarget } from "./formfavUi";
import { fromMetres, hasMetres, usDistance } from "./usDistance";
import { fmt } from "../../appTime";
import SaddleTowel from "../SaddleTowel";
import AiLaunch from "../../ai/AiLaunch";
import { RunnerCards } from "./runnerSheet";
import { factsFromRunner, type HorseOpen } from "../../share/horseCardFacts";

/** Stayblz Data → FormFav dialogs: one race (form, predictions, result) and jockey / trainer / runner / track stats. */

// ── Race ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

type RaceView = "form" | "predictions" | "result";

function raceSurface(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const value = row.surface ?? row.trackSurface ?? row.track_surface;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function RaceDialog({
  where,
  onClose,
  onStats,
  onHorse,
  initialView = "form",
}: {
  where: RaceWhere;
  onClose: () => void;
  onStats: (t: StatsTarget) => void;
  /** A runner's name opens that horse (as the Horses tab does). Greyhound races keep plain names. */
  onHorse?: (horse: HorseOpen) => void;
  /** Finished races open on the result. An upcoming race stays on form. */
  initialView?: RaceView;
}) {
  const { data, error, retry } = useDetail(() => formFav.race(where));
  const [view, setView] = useState<RaceView>(initialView);
  const form = data?.form;
  const money = form ? raceMoneyView(form) : null;
  const prizeAmount = form ? positiveAmount(form.prizeMoney) : null;
  const hidePrize = form != null && prizeAmount !== null && readRaceMoney(form).purse === prizeAmount;
  const horseCode: IndexCode | null = where.code === "gallops" || where.code === "harness" ? where.code : null;
  const runnerPrice = (row: { number: number | null; name: string | null }) =>
    form ? claimRunner(form.runners, row, money?.currency ?? "USD") : row;
  const openHorse = (name: string) => {
    if (!onHorse || !horseCode) return;
    const raw =
      form?.runners.find((row) => (row.name ?? "").trim() === name.trim()) ??
      data?.results?.placings.find((row) => (row.name ?? "").trim() === name.trim()) ??
      null;
    onHorse({ name, code: horseCode, card: raw ? factsFromRunner(raw, form, where) : { raceDate: where.date, raceNumber: where.race, slug: where.track, country: where.country, timezone: where.tz, code: horseCode, post: form?.startTime, distance: form?.distance, track: form?.track } });
  };
  // User, 2026-12-01: the horse in a race's details opens its details, like jockeys and trainers open their stats.
  const runner = (name: string | null) =>
    name && onHorse && horseCode ? (
      <button type="button" className="cm-link sd-runner sd-horse-link" onClick={() => openHorse(name)}>
        {name}
      </button>
    ) : (
      <strong>{name ?? "—"}</strong>
    );
  const person = (kind: "jockey" | "trainer", name: string | null) =>
    name ? (
      <button type="button" className="cm-link" onClick={() => onStats({ kind, name, code: where.code })}>
        {name}
      </button>
    ) : (
      "—"
    );
  return (
    <DetailShell label={form ? `${form.track} race ${form.raceNumber}` : "Race"} onClose={onClose}>
      {!data || !form ? (
        <DetailState error={error} retry={retry} />
      ) : (
        <>
          <header className="sd-detail-head">
            <span className="sd-micro">
              {form.track} · Race {form.raceNumber}
            </span>
            <h2>{form.raceName ?? `Race ${form.raceNumber}`}</h2>
            <p className="sd-facts">
              {[
                usDistance(form.distance),
                raceSurface(form),
                form.raceClass,
                form.condition,
                form.weather,
                hidePrize ? null : form.prizeMoney && /^\d+$/.test(form.prizeMoney)
                  ? `${Number(form.prizeMoney).toLocaleString("en-US")} prize money`
                  : form.prizeMoney,
                form.numberOfRunners !== null ? `${form.numberOfRunners} runners` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {money && <RaceMoneyPills race={form} prominent />}
            {clock(form.startTime) && <p className="sd-post sd-num">{clock(form.startTime)} · {dateLabel(where.date, "short")}</p>}
            {form.abandoned && <span className="sd-pill is-off">Abandoned</span>}
            <p className="sd-ff-actions">
              <button
                type="button"
                className="sd-glass-pill"
                onClick={() =>
                  onStats({ kind: "track", slug: where.track, name: form.track ?? where.track, code: where.code, country: where.country })
                }
              >
                Track bias
              </button>
              <AiLaunch
                tool="race-briefing"
                label="AI Race Briefing"
                prefill={{
                  race: form.raceName ?? "",
                  raceNumber: String(where.race),
                  track: form.track ?? "",
                  date: where.date,
                  distance: form.distance ?? "",
                  raceClass: form.raceClass ?? "",
                  surface: raceSurface(form) ?? "",
                  runners: form.numberOfRunners != null ? String(form.numberOfRunners) : "",
                  source: "entries-results",
                }}
              />
            </p>
          </header>

          {savedRacingNote(data) && (
            <p className={`sd-saved gx-glass${savedRacingWarns(data) ? " is-warn" : ""}`} role="status">
              {savedRacingNote(data)}
            </p>
          )}

          <nav className="cm-seg" aria-label="Race views">
            <button type="button" aria-pressed={view === "form"} onClick={() => setView("form")}>
              Form
            </button>
            <button type="button" aria-pressed={view === "predictions"} onClick={() => setView("predictions")}>
              Predictions
            </button>
            <button type="button" aria-pressed={view === "result"} onClick={() => setView("result")}>
              Result
            </button>
          </nav>

          {view === "form" && (
            <RunnerCards runners={form.runners} race={form} currency={money?.currency ?? "USD"} nameOf={runner} person={person} />
          )}

          {view === "predictions" &&
            (data.predictions && data.predictions.runners.length ? (
              <>
                <p className="sd-muted">
                  Stayblz model
                  {data.predictions.confidence && ` · ${label(data.predictions.confidence)} confidence`}
                  {data.predictions.predictedAt && ` · predicted ${fmt(data.predictions.predictedAt, { dateStyle: "medium", timeStyle: "short" })}`}
                </p>
                <Table
                  head={["Rank", "#", "Runner", "Win", "Place"]}
                  rows={[...data.predictions.runners]
                    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
                    .map((p) => ({
                      key: `${p.number}-${p.name}`,
                      cells: [
                        p.rank ?? "—",
                        <SaddleTowel program={p.number} />,
                        runner(p.name),
                        <Bar value={p.winProb} />,
                        <Bar value={p.placeProb} />,
                      ],
                    }))}
                />
              </>
            ) : (
              <p className="sd-muted">No predictions for this race. Predictions appear close to race day when there is enough data.</p>
            ))}

          {view === "result" &&
            (data.results && data.results.placings.length ? (
              <>
                <p className="sd-muted">
                  {label(data.results.status)} result{data.results.revised && " (revised)"}
                </p>
                <div className="sd-result-table">
                  <Table
                    head={["Fin", "#", "Runner", "Margin", "SP", "Jockey"]}
                    rows={[...data.results.placings]
                      .sort((a, b) => (a.scratched ? 1 : 0) - (b.scratched ? 1 : 0) || (a.position ?? 99) - (b.position ?? 99))
                      .map((p) => ({
                        key: `${p.number}-${p.name}`,
                        scratched: p.scratched,
                        cells: [
                          p.scratched ? "SCR" : (p.position ?? "—"),
                          <SaddleTowel program={p.number} />,
                          <>
                            {runner(p.name)}
                            <RunnerClaimTag race={form} runner={runnerPrice(p)} />
                          </>,
                          p.margin ?? "—",
                          p.startingPrice !== null ? `$${p.startingPrice.toFixed(2)}` : "—",
                          person("jockey", p.jockey),
                        ],
                      }))}
                  />
                </div>
                <ol className="sd-result-cards">
                  {[...data.results.placings]
                    .sort((a, b) => (a.scratched ? 1 : 0) - (b.scratched ? 1 : 0) || (a.position ?? 99) - (b.position ?? 99))
                    .map((p) => (
                      <li key={`${p.number}-${p.name}`} className={p.scratched ? "is-scratched" : undefined}>
                        <span className="sd-result-fin">{p.scratched ? "SCR" : (p.position ?? "—")}</span>
                        <SaddleTowel program={p.number} />
                        <div className="sd-result-who">
                          <span>
                            {runner(p.name)}
                            <RunnerClaimTag race={form} runner={runnerPrice(p)} />
                          </span>
                          <small className="sd-result-detail">
                            {p.jockey ? (
                              <span className="sd-result-bit">
                                <span className="sd-result-k">Jockey</span> {person("jockey", p.jockey)}
                              </span>
                            ) : null}
                            {p.margin ? (
                              <span className="sd-result-bit">
                                {p.jockey ? " · " : ""}
                                <span className="sd-result-k">Margin</span> {p.margin}
                              </span>
                            ) : null}
                            {p.startingPrice !== null ? (
                              <span className="sd-result-sp">
                                {p.jockey || p.margin ? " · " : ""}
                                <span className="sd-result-k">SP</span> ${p.startingPrice.toFixed(2)}
                              </span>
                            ) : null}
                          </small>
                        </div>
                      </li>
                    ))}
                </ol>
              </>
            ) : (
              <p className="sd-muted">No result yet.</p>
            ))}
        </>
      )}
    </DetailShell>
  );
}


// ── Stats dialog ──────────────────────────────────────────────────────────────────────────────────────────────────────

export function StatsDialog({ target, onClose }: { target: StatsTarget; onClose: () => void }) {
  const key = target.kind === "runner" ? `r${target.id}` : target.kind === "track" ? `t${target.slug}` : `${target.kind}${target.name}`;
  return (
    <DetailShell label={target.name} onClose={onClose}>
      {target.kind === "runner" ? (
        <RunnerStatsView key={key} id={target.id} />
      ) : target.kind === "track" ? (
        <TrackBiasView key={key} target={target} />
      ) : (
        <PersonStatsView key={key} target={target} />
      )}
    </DetailShell>
  );
}


/** A jockey or trainer: our US/Canada 30-day summary (from the A–Z list) and FormFav's career stats by name. */
export function PersonStatsView({
  target,
}: {
  target: { kind: "jockey" | "trainer"; name: string; code?: RaceCode; summary?: PersonRow; older?: boolean };
}) {
  const { data, error, retry } = useDetail(() =>
    formFav.person(target.kind, target.name, target.code === "greyhounds" ? undefined : target.code, target.older),
  );
  const career = data && !data.noStats ? data : null;
  const s = target.summary;
  return (
    <>
      <header className="sd-detail-head">
        <span className="sd-track">{target.kind}</span>
        <h2>{data?.name ?? target.name}</h2>
        {career && (
          <p className="sd-facts">
            Career: {n(career.totalStarts)} starts · {n(career.totalWins)} wins · {pct(career.winRate)} win · {pct(career.placeRate)} place
          </p>
        )}
        {savedRacingNote(data) && (
          <p className={`sd-saved gx-glass${savedRacingWarns(data) ? " is-warn" : ""}`} role="status">
            {savedRacingNote(data)}
          </p>
        )}
        {data?.noStats && <p className="sd-facts">No career stats are on file for this person. Counts below are from races Stayblz already saved.</p>}
        {data?.countryConfirmed === false && <span className="sd-pill">Where this person rides is not confirmed</span>}
        {career && (career.bestCondition || career.worstCondition) && (
          <p className="sd-facts">
            Best on {text(career.bestCondition)} · weakest on {text(career.worstCondition)}
          </p>
        )}
        {data?.ambiguous && <span className="sd-pill">Shared name: these stats may mix people</span>}
      </header>
      {data?.history && (
        <>
          <h3>Stayblz history (US &amp; Canada)</h3>
          <Facts
            items={[
              [target.kind === "jockey" ? "Rides" : "Runners", n(data.history.rides)],
              ["Wins", n(data.history.wins)],
              ["Top 3", n(data.history.places)],
              ["Tracks", n(data.history.tracks)],
              ["First", data.history.firstRide ? dateLabel(data.history.firstRide, "short") : "—"],
              ["Last", data.history.lastRide ? dateLabel(data.history.lastRide, "short") : "—"],
            ]}
          />
        </>
      )}
      {s && (
        <>
          <h3>US &amp; Canada, last 30 days</h3>
          <Facts
            items={[
              [target.kind === "jockey" ? "Rides" : "Runners", n(s.rides)],
              ["Wins", n(s.wins)],
              ["Win rate", pct(s.winRate)],
              ["Top 3", n(s.places)],
              ["Tracks", n(s.tracks)],
              ["Entered next", n(s.upcoming)],
            ]}
          />
        </>
      )}
      {!data ? (
        s && error ? (
          <p className="sd-muted">{error === "Not found." ? "No career record is on file under this name." : error}</p>
        ) : (
          <DetailState error={error} retry={retry} />
        )
      ) : !career ? null : (
        <>
          <h3>Career by track</h3>
          <Table
            head={["Track", "Starts", "Wins", "Win", "Place"]}
            rows={(career.tracks ?? []).map((r, i) => ({ key: `${r.venue}-${i}`, cells: [text(r.venue), ...rateCols(r)] }))}
            empty="Not enough data."
          />
          {career.conditions && career.conditions.length > 0 && (
            <>
              <h3>Track conditions</h3>
              <Table
                head={["Condition", "Starts", "Wins", "Win", "Place"]}
                rows={career.conditions.map((r, i) => ({ key: `${r.condition}-${i}`, cells: [text(r.condition), ...rateCols(r)] }))}
              />
            </>
          )}
        </>
      )}
    </>
  );
}

export function RunnerStatsView({ id }: { id: number }) {
  const { data, error, retry } = useDetail(() => formFav.runner(id));
  if (!data) return <DetailState error={error} retry={retry} />;
  const r = data.runner ?? {};
  const c = data.career ?? {};
  return (
    <>
      <header className="sd-detail-head">
        <span className="sd-track">Runner{typeof r.country === "string" ? ` · ${r.country}` : ""}</span>
        <h2>{text(r.name)}</h2>
        <p className="sd-facts">
          {[
            typeof r.age === "number" ? `${r.age}yo` : null,
            typeof r.sex === "string" ? label(r.sex) : null,
            typeof r.sire === "string" ? `${r.sire} × ${text(r.dam)}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="sd-facts">
          {n(c.totalStarts)} starts · {n(c.wins)}-{n(c.seconds)}-{n(c.thirds)} · {pct(c.winRate as number | null)} win ·{" "}
          {pct(c.placeRate as number | null)} place
          {typeof r.lastRaceDate === "string" && ` · last start ${dateLabel(r.lastRaceDate, "short")}`}
        </p>
      </header>
      <Facts
        items={[
          ["Form trend", data.formTrend ? label(data.formTrend.trendDirection as string) : null],
          ["Last 5 win rate", data.formTrend ? pct(data.formTrend.last5WinRate as number | null) : null],
          ["Class rating", data.classProfile ? `${n(data.classProfile.currentRating)} (peak ${n(data.classProfile.peakRating)})` : null],
          ["Class trend", data.classProfile ? label(data.classProfile.trend as string) : null],
          ["Running style", data.runningStyle ? label(data.runningStyle.finishingStyle as string) : null],
          ["Gate speed", data.runningStyle ? label(data.runningStyle.gateSpeed as string) : null],
          ["Trials", data.trialForm ? `${n(data.trialForm.totalTrials)} (${n(data.trialForm.trialWins)} won)` : null],
        ]}
      />
      <h3>Distances</h3>
      <Table
        head={["Distance", "Starts", "Wins", "Win", "Place"]}
        rows={(data.distances ?? []).map((d, i) => ({
          key: `${d.distanceMeters}-${i}`,
          cells: [typeof d.distanceMeters === "number" ? fromMetres(d.distanceMeters) || "—" : "—", ...rateCols(d)],
        }))}
        empty="Not enough data."
      />
      {data.venues && data.venues.length > 0 && (
        <>
          <h3>Tracks</h3>
          <Table
            head={["Track", "Starts", "Wins", "Win", "Place"]}
            rows={data.venues.map((v, i) => ({ key: `${v.venue}-${i}`, cells: [text(v.venue), ...rateCols(v)] }))}
          />
        </>
      )}
      {data.conditions && data.conditions.length > 0 && (
        <>
          <h3>Track conditions</h3>
          <Table
            head={["Condition", "Starts", "Wins", "Win", "Place"]}
            rows={data.conditions.map((v, i) => ({ key: `${v.condition}-${i}`, cells: [label(v.condition as string), ...rateCols(v)] }))}
          />
        </>
      )}
      {data.jockeys && data.jockeys.length > 0 && (
        <>
          <h3>Jockeys</h3>
          <Table
            head={["Jockey", "Starts", "Wins", "Win", "Place"]}
            rows={data.jockeys.map((v, i) => ({ key: `${v.jockeyName}-${i}`, cells: [text(v.jockeyName), ...rateCols(v)] }))}
          />
        </>
      )}
      {data.sire && (
        <>
          <h3>Sire</h3>
          <Facts
            items={[
              ["Sire", text(data.sire.sireName)],
              ["Progeny", n(data.sire.totalProgeny)],
              ["Progeny win rate", pct(data.sire.winRate as number | null)],
              ["Best distance", text(usDistance(data.sire.bestDistanceCategory as string | null))],
              ["Debut win rate", pct(data.sire.debutWinRate as number | null)],
            ]}
          />
        </>
      )}
    </>
  );
}

export function TrackBiasView({ target }: { target: { slug: string; name: string; code: RaceCode; country: string } }) {
  const { data, error, retry } = useDetail(() => formFav.trackBias(target.slug, target.code, target.country));
  if (!data) return <DetailState error={error} retry={retry} />;
  const pp = (v: unknown) => (typeof v === "number" ? `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)} pts` : "—");
  return (
    <>
      <header className="sd-detail-head">
        <span className="sd-track">Track bias</span>
        <h2>{data.venue ?? target.name}</h2>
        <p className="sd-facts">
          {n(data.totalRaces)} races · expected win rate {pct(data.expectedWinRate)} · bias {label(data.biasStrength)}
        </p>
        <p className="sd-facts">
          Strongest barrier {data.strongestBarrier ?? "—"} · weakest {data.weakestBarrier ?? "—"}
        </p>
      </header>
      <h3>Barriers</h3>
      <Table
        head={["Barrier", "Starts", "Wins", "Win", "Place", "Edge"]}
        rows={(data.barriers ?? []).map((b, i) => ({
          key: `${b.barrierNumber}-${i}`,
          cells: [n(b.barrierNumber), ...rateCols(b), pp(b.advantage)],
        }))}
        empty="Not enough data."
      />
      {data.distances.length > 0 && (
        <>
          <h3>By distance</h3>
          <Table
            head={["Distance", "Races", "Strongest", "Weakest", "Bias"]}
            rows={data.distances.map((d, i) => ({
              key: `${d.category}-${i}`,
              cells: [
                // FormFav's category can carry metres ("1000-1200m"): shown in furlongs, without repeating the range.
                `${text(usDistance(d.category))}${d.minDistance !== null && !hasMetres(d.category) ? ` (${fromMetres(d.minDistance)}–${d.maxDistance !== null ? fromMetres(d.maxDistance) : ""})` : ""}`,
                n(d.totalRaces),
                d.strongestBarrier ?? "—",
                d.weakestBarrier ?? "—",
                label(d.biasStrength),
              ],
            }))}
          />
        </>
      )}
    </>
  );
}

