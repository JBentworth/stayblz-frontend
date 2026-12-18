import { useState } from "react";
import { dateLabel } from "../racing/format";
import { DetailShell, DetailState, useDetail } from "./detail";
import { formFav, type IndexCode, type PersonRow, type RaceCode, type RaceWhere } from "./formfavApi";
import { RaceMoneyPills, RunnerClaimTag } from "./RaceMoney";
import { claimRunner, positiveAmount, raceMoneyView, readRaceMoney } from "./raceMoney";
import { Bar, Facts, Table, clock, label, n, pct, rateCols, text, type StatsTarget } from "./formfavUi";
import { fromMetres, hasMetres, usDistance } from "./usDistance";
import { fmt } from "../../appTime";
import SaddleTowel from "../SaddleTowel";
import AiLaunch from "../../ai/AiLaunch";

/** Stayblz Data → FormFav dialogs: one race (form, predictions, result) and jockey / trainer / runner / track stats. */

// ── Race ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

type RaceView = "form" | "predictions" | "result";

export function RaceDialog({
  where,
  onClose,
  onStats,
  onHorse,
}: {
  where: RaceWhere;
  onClose: () => void;
  onStats: (t: StatsTarget) => void;
  /** A runner's name opens that horse (as the Horses tab does). Greyhound races keep plain names. */
  onHorse?: (horse: { name: string; code: IndexCode }) => void;
}) {
  const { data, error, retry } = useDetail(() => formFav.race(where));
  const [view, setView] = useState<RaceView>("form");
  const form = data?.form;
  const money = form ? raceMoneyView(form) : null;
  const prizeAmount = form ? positiveAmount(form.prizeMoney) : null;
  const hidePrize = form != null && prizeAmount !== null && readRaceMoney(form).purse === prizeAmount;
  const horseCode: IndexCode | null = where.code === "gallops" || where.code === "harness" ? where.code : null;
  const runnerPrice = (row: { number: number | null; name: string | null }) =>
    form ? claimRunner(form.runners, row, money?.currency ?? "USD") : row;
  // User, 2026-12-01: the horse in a race's details opens its details, like jockeys and trainers open their stats.
  const runner = (name: string | null) =>
    name && onHorse && horseCode ? (
      <button type="button" className="cm-link sd-runner" onClick={() => onHorse({ name, code: horseCode })}>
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
            <span className="sd-track">
              {form.track} · Race {form.raceNumber} · {dateLabel(where.date, "short")}
              {clock(form.startTime) && ` · ${clock(form.startTime)}`}
            </span>
            <h2>{form.raceName ?? `Race ${form.raceNumber}`}</h2>
            <p className="sd-facts">
              {[
                usDistance(form.distance),
                form.raceClass,
                form.condition,
                form.weather,
                hidePrize ? null : form.prizeMoney && /^\d+$/.test(form.prizeMoney)
                  ? `${Number(form.prizeMoney).toLocaleString()} prize money`
                  : form.prizeMoney,
                form.numberOfRunners !== null ? `${form.numberOfRunners} runners` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {money && <RaceMoneyPills race={form} prominent />}
            {form.abandoned && <span className="sd-pill is-off">Abandoned</span>}
            <p className="sd-ff-actions">
              <button
                type="button"
                className="cm-btn cm-btn-sm"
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
                  race: form.raceName ?? `Race ${form.raceNumber}`,
                  track: form.track ?? "",
                  date: where.date,
                  source: "entries-results",
                }}
              />
            </p>
          </header>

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
            <Table
              head={["#", "Runner", "Bar", "Jockey", "Trainer", "Wt", "Form", "Win", "Place"]}
              rows={form.runners.map((r) => ({
                key: `${r.number}-${r.name}`,
                scratched: r.scratched,
                cells: [
                  <SaddleTowel program={r.number} />,
                  <>
                    {runner(r.name)}
                    {(r.age || r.sex) && <small> {[r.age ? `${r.age}yo` : null, r.sex].filter(Boolean).join(" ")}</small>}
                    {r.badges.length > 0 && (
                      <span className="sd-ff-badges">
                        {r.badges.map((b, i) => (
                          <span key={i} className={`sd-ff-badge${b.sentiment === "-" ? " is-neg" : ""}`} title={b.detail ?? undefined}>
                            {b.label}
                          </span>
                        ))}
                      </span>
                    )}
                    <RunnerClaimTag race={form} runner={r} />
                  </>,
                  r.barrier ?? "—",
                  person("jockey", r.jockey),
                  person("trainer", r.trainer),
                  r.weight ?? "—",
                  <code>{r.form ?? "—"}</code>,
                  pct(r.stats?.overall?.winPercent),
                  pct(r.stats?.overall?.placePercent),
                ],
              }))}
              empty="No runners listed yet."
            />
          )}

          {view === "predictions" &&
            (data.predictions && data.predictions.runners.length ? (
              <>
                <p className="sd-muted">
                  FormFav model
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
              <p className="sd-muted">No predictions for this race. FormFav predicts races with enough data, close to race day.</p>
            ))}

          {view === "result" &&
            (data.results && data.results.placings.length ? (
              <>
                <p className="sd-muted">
                  {label(data.results.status)} result{data.results.revised && " (revised)"}
                </p>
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
        {data?.noStats && <p className="sd-facts">FormFav has no career stats for this person.</p>}
        {data?.countryConfirmed === false && <span className="sd-pill">FormFav doesn't confirm where this person rides</span>}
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
          <p className="sd-muted">{error === "Not found." ? "FormFav has no career record under this name." : error}</p>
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

