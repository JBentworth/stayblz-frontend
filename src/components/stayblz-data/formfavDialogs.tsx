import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { dateLabel } from "../racing/format";
import { formatRaceMargin } from "./resultsFormat";
import { hasMarginValue, hasStartingPrice, resultColumnFlags } from "./resultColumns";
import { ApiError } from "../../api";
import { DetailShell, DetailState, useDetail } from "./detail";
import { cachedRaceDetail, formFav, raceDetailKey, type Country, type IndexCode, type PersonRow, type RaceCode, type RaceWhere, type Zone } from "./formfavApi";
import { arrowRaceStep, meetingRaceNumbers, raceNavState } from "./raceCardNav";
import { RaceMoneyPills, RunnerClaimTag } from "./RaceMoneyPills";
import { claimRunner, positiveAmount, raceMoneyView, readRaceMoney } from "./raceMoney";
import { Bar, Facts, RateSplit, Table, clock, countWord, label, mergeCareerTracks, mergeDistanceSplits, mergeSplitRows, n, pct, rateCols, savedRacingNote, savedRacingWarns, text, type StatsTarget } from "./formfavUi";
import { splitConditionRows } from "./conditionSplits";
import { fromMetres, hasMetres, usDistance } from "./usDistance";
import { fmt } from "../../appTime";
import SaddleTowel from "../SaddleTowel";
import { aiApi } from "../../ai/api";
import { useAiOptional } from "../../ai/context";
import { briefingHasVisibleContent, hasSuite, type AiResult } from "../../ai/contract";
import { AI_UNLOCK } from "../../ai/homes";
import { RaceBriefDisclosure, RaceBriefView } from "../../ai/ResultActions";
import { RunnerCards } from "./runnerSheet";
import { careerBestLine, laterDay } from "./personStats";
import { formatPersonName } from "../../share/personName";
import { StayblzLoading } from "../StartupLoader";
import { raceConditions } from "./meetingSearch";
import { factsFromRunner, type HorseOpen } from "../../share/horseCardFacts";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

/** Stayblz Data → FormFav dialogs: one race (form, predictions, result) and jockey / trainer / runner / track stats. */

// ── Race ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RaceView = "form" | "predictions" | "result" | "briefing";

export const BRIEFING_TIMEOUT_NOTICE = "Briefing is taking too long — showing Stayblz data";

function briefingTimedOut(reason: unknown) {
  return reason instanceof ApiError && (reason.status === 504 || reason.code === "timeout" || reason.status === 0 && reason.code === "timeout");
}

const briefLoads = new Map<string, Promise<AiResult | null>>();

function raceSurface(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const value = row.surface ?? row.trackSurface ?? row.track_surface;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// SB-090: the Predictions tab. Desktop keeps the table; narrow sheets (under 640px of room) show one compact card per
// runner so RANK, horse names and the Win/Place percentages never break mid-word.
function Predictions({
  runners,
  nameOf,
}: {
  runners: { number: number | null; name: string | null; winProb: number | null; placeProb: number | null; rank: number | null }[];
  nameOf: (name: string | null, row?: unknown) => ReactNode;
}) {
  const sorted = [...runners].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  return (
    <div className="sd-pred">
      <div className="sd-table-wrap sd-pred-table">
        <table className="sd-table">
          <thead>
            <tr>
              {["Rank", "#", "Runner", "Win", "Place"].map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => (
              <tr key={`${p.number}-${p.name}`}>
                <td className="sd-pred-rank">{p.rank ?? "—"}</td>
                <td>
                  <SaddleTowel program={p.number} />
                </td>
                <td className="sd-pred-runner">{nameOf(p.name, p)}</td>
                <td>
                  <PredBar kind="Win" value={p.winProb} />
                </td>
                <td>
                  <PredBar kind="Place" value={p.placeProb} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ol className="sd-pred-cards" aria-label="Predictions by rank">
        {sorted.map((p) => (
          <li key={`${p.number}-${p.name}`} className="sd-pred-card">
            <div className="sd-pred-card-top">
              <span className="sd-pred-rank" aria-label={`Rank ${p.rank ?? "unknown"}`}>
                {p.rank ?? "—"}
              </span>
              <SaddleTowel program={p.number} />
              <span className="sd-pred-runner">{nameOf(p.name, p)}</span>
            </div>
            <div className="sd-pred-card-probs">
              <PredBar kind="Win" value={p.winProb} labelled />
              <PredBar kind="Place" value={p.placeProb} labelled />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function PredBar({ kind, value, labelled = false }: { kind: "Win" | "Place"; value: number | null; labelled?: boolean }) {
  return (
    <span className={`sd-pred-prob${kind === "Place" ? " is-place" : ""}`}>
      {labelled && (
        <span className="sd-pred-prob-label" aria-hidden="true">
          {kind}
        </span>
      )}
      <Bar value={value} />
    </span>
  );
}

const CARD_ZONES: Zone[] = ["America/New_York", "America/Los_Angeles"];

/**
 * SB-089: the race numbers on this race's card, for callers that do not have the card's race list
 * (dashboard, horse profiles, TV finder). One meetings request for the race's day; a failure hides the bar.
 */
function useCardRaceNumbers(where: RaceWhere, given: readonly (number | null)[] | undefined): readonly (number | null)[] | null {
  const [found, setFound] = useState<{ key: string; races: number[] | null } | null>(null);
  const cardKey = `${where.date}|${where.track}|${where.code}|${where.country}|${where.tz}`;
  useEffect(() => {
    if (given) return;
    const controller = new AbortController();
    const zones = CARD_ZONES.includes(where.tz as Zone) ? [where.tz as Zone] : CARD_ZONES;
    const countries: Country[] = where.country === "ca" ? ["ca"] : ["us"];
    formFav
      .meetings({ from: where.date, to: where.date, codes: [where.code], zones, countries }, controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) setFound({ key: cardKey, races: meetingRaceNumbers(body.meetings ?? [], where) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFound({ key: cardKey, races: null });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardKey, given === undefined]);
  if (given) return given;
  return found && found.key === cardKey ? found.races : null;
}

export function RaceDialog({
  where,
  onClose,
  onStats: _onStats,
  onHorse,
  cardRaces,
  onRaceChange,
  startBriefing = false,
  briefingHorse = "",
  view: viewProp,
  onViewChange,
}: {
  where: RaceWhere;
  onClose: () => void;
  onStats: (t: StatsTarget) => void;
  /** Open on the Briefing tab. Used by old `/ai?tool=race-briefing` links. */
  startBriefing?: boolean;
  briefingHorse?: string;
  /** When set, the race tab comes from the caller (Stayblz Data URL). */
  view?: RaceView;
  onViewChange?: (view: RaceView) => void;
  /** A runner's name opens that horse (as the Horses tab does). Greyhound races keep plain names. */
  onHorse?: (horse: HorseOpen) => void;
  /**
   * SB-089: race numbers on the track's card, when the caller has them. Left out, the dialog looks the card up
   * for the race's day so prev/next still works from the dashboard, horse profiles and the TV finder.
   */
  cardRaces?: readonly (number | null)[];
  /** SB-089: told when prev/next moves to another race on the card. */
  onRaceChange?: (where: RaceWhere) => void;
}) {
  // SB-089: prev/next moves within the dialog; the caller's `where` is the race it opened.
  const [current, setCurrent] = useState(where);
  const openedKey = raceDetailKey(where);
  const openedRef = useRef(openedKey);
  useEffect(() => {
    if (openedRef.current !== openedKey) {
      openedRef.current = openedKey;
      setCurrent(where);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedKey]);
  const card = useCardRaceNumbers(current, cardRaces);
  const nav = raceNavState(card, current.race);
  const [innerView, setInnerView] = useState<RaceView>(startBriefing ? "briefing" : "form");
  const view = viewProp ?? innerView;
  const setView = (next: RaceView) => {
    onViewChange?.(next);
    if (viewProp == null) setInnerView(next);
  };
  useEffect(() => {
    if (viewProp != null) return;
    setInnerView(startBriefing ? "briefing" : "form");
  }, [startBriefing, viewProp]);
  const barRef = useRef<HTMLDivElement>(null!);
  const goTo = (race: number | null) => {
    if (race == null || race === current.race) return;
    const next = { ...current, race };
    setCurrent(next);
    onRaceChange?.(next);
    // Show the new race from its header and runners.
    const modal = barRef.current?.closest(".modal");
    if (modal) modal.scrollTop = 0;
    const body = modal?.querySelector(".sd-modal-body");
    if (body) body.scrollTop = 0;
  };
  const navRef = useRef({ nav, goTo });
  navRef.current = { nav, goTo };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = arrowRaceStep(e.key, e.target, e);
      if (!step || e.defaultPrevented) return;
      // Only the top-most dialog handles keys (a horse or stats dialog may sit above).
      const dialogs = document.querySelectorAll(".modal");
      const mine = barRef.current?.closest(".modal");
      if (!mine || dialogs[dialogs.length - 1] !== mine) return;
      const state = navRef.current.nav;
      if (!state) return;
      const target = step < 0 ? state.prev : state.next;
      if (target == null) return;
      e.preventDefault();
      navRef.current.goTo(target);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const toolbar = nav ? (
    <nav className="sd-race-nav" aria-label="Race navigation" data-testid="race-nav">
      <button
        type="button"
        className="sd-race-nav-btn"
        aria-label="Previous race"
        disabled={nav.prev == null}
        onClick={() => goTo(nav.prev)}
      >
        <span aria-hidden="true">‹</span> Prev
      </button>
      <span className="sd-race-nav-pos sd-num" aria-live="polite">
        Race {nav.position} of {nav.total}
      </span>
      <button
        type="button"
        className="sd-race-nav-btn"
        aria-label="Next race"
        disabled={nav.next == null}
        onClick={() => goTo(nav.next)}
      >
        Next <span aria-hidden="true">›</span>
      </button>
    </nav>
  ) : null;
  return (
    <>
      <RaceDialogBody
        key={raceDetailKey(current)}
        where={current}
        onClose={onClose}
        onHorse={onHorse}
        view={view}
        setView={setView}
        startBriefing={startBriefing}
        briefingHorse={briefingHorse}
        toolbar={toolbar}
        barRef={barRef}
      />
    </>
  );
}
function RaceDialogBody({
  where,
  onClose,
  onHorse,
  view,
  setView,
  startBriefing = false,
  briefingHorse = "",
  toolbar,
  barRef,
}: {
  where: RaceWhere;
  onClose: () => void;
  onStats?: (t: StatsTarget) => void;
  onHorse?: (horse: HorseOpen) => void;
  view: RaceView;
  setView: (view: RaceView) => void;
  startBriefing?: boolean;
  briefingHorse?: string;
  toolbar: React.ReactNode;
  barRef: React.RefObject<HTMLDivElement>;
}) {
  const ai = useAiOptional();
  const cached = cachedRaceDetail(where);
  const { data: loaded, error, retry } = useDetail(() => formFav.race(where));
  const data = loaded ?? cached;
  const [nested, setNested] = useState<StatsTarget | null>(null);
  const [brief, setBrief] = useState<AiResult | null>(null);
  const [briefError, setBriefError] = useState("");
  const [briefBusy, setBriefBusy] = useState(false);
  const [briefTimedOut, setBriefTimedOut] = useState(false);
  const briefAttempt = useRef(0);
  const form = data?.form;
  const money = form ? raceMoneyView(form) : null;
  const prizeAmount = form ? positiveAmount(form.prizeMoney) : null;
  const hidePrize = form != null && prizeAmount !== null && readRaceMoney(form).purse === prizeAmount;
  const horseCode: IndexCode | null = where.code === "gallops" || where.code === "harness" ? where.code : null;
  const loadBrief = (retry = false) => {
    if (!form || briefBusy) return;
    if (!retry && brief) return;
    if (!ai || ai.phase === "idle" || ai.phase === "loading") return;
    if (!hasSuite(ai.status)) {
      setBriefError("Unlock Stayblz AI to brief this race. Nothing was generated.");
      return;
    }
    const attempt = ++briefAttempt.current;
    setBriefBusy(true);
    setBriefError("");
    if (retry) {
      setBrief(null);
      setBriefTimedOut(false);
    }
    const body = {
      ...(briefingHorse ? { horse: briefingHorse } : {}),
      race: form.raceName ?? "",
      raceNumber: String(where.race),
      track: form.track ?? where.track,
      date: where.date,
      distance: form.distance ?? "",
      raceClass: form.raceClass ?? "",
      surface: raceSurface(form) ?? "",
      runners: form.numberOfRunners != null ? String(form.numberOfRunners) : "",
      source: "entries-results",
    };
    const key = JSON.stringify(body);
    if (retry) briefLoads.delete(key);
    const pending = briefLoads.get(key) ?? aiApi.run("race-briefing", body);
    briefLoads.set(key, pending);
    void pending
      .then((result) => {
        if (attempt !== briefAttempt.current) return;
        if (!result || !briefingHasVisibleContent(result)) setBriefError("Stayblz AI returned no briefing. Nothing was added.");
        else setBrief(result);
      })
      .catch(async (reason) => {
        if (attempt !== briefAttempt.current) return;
        if (briefingTimedOut(reason)) {
          setBriefTimedOut(true);
          setBriefBusy(false);
          try {
            const facts = await aiApi.run("race-briefing", { ...body, factsOnly: true });
            if (attempt !== briefAttempt.current) return;
            if (facts && briefingHasVisibleContent(facts)) setBrief(facts);
          } catch {
            /* Stayblz data is optional when the full briefing times out. */
          }
          return;
        }
        setBriefError(reason instanceof Error && reason.message.trim() ? reason.message : "The briefing could not be loaded.");
      })
      .finally(() => {
        if (briefLoads.get(key) === pending) briefLoads.delete(key);
        if (attempt === briefAttempt.current) setBriefBusy(false);
      });
  };
  useEffect(() => {
    if (!startBriefing) return;
    setView("briefing");
  }, [setView, startBriefing]);
  useEffect(() => {
    if (!startBriefing || !form) return;
    if (!ai || ai.phase === "idle" || ai.phase === "loading") return;
    loadBrief();
    // The old race link spent a run once the race was known. Open that same briefing here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai?.phase, ai?.status, form, startBriefing]);
  useEffect(() => {
    if (view !== "briefing" || !form) return;
    if (!ai || ai.phase === "idle" || ai.phase === "loading") return;
    loadBrief();
    // A Briefing click while AI status is still loading should start once that status arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai?.phase, ai?.status, form, view]);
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
  const runner = (name: string | null, row?: unknown) => {
    const label = name && onHorse && horseCode ? (
      <button type="button" className="cm-link sd-runner sd-horse-link" onClick={() => openHorse(name)}>
        {name}
      </button>
    ) : (
      <strong>{name ?? "—"}</strong>
    );
    return (
      <>
        {label}
        <HorsePedigreeLine horse={row ?? { name }} />
      </>
    );
  };
  const person = (kind: "jockey" | "trainer", name: string | null) => {
    const shown = formatPersonName(name);
    return shown ? (
      <button type="button" className="cm-link" onClick={() => setNested({ kind, name: shown, code: where.code })}>
        {shown}
      </button>
    ) : (
      "—"
    );
  };
  return (
    <DetailShell label={form ? `${form.track} race ${form.raceNumber}` : "Race"} onClose={onClose} toolbar={toolbar} barRef={barRef} className="sd-race-modal">
      {nested ? (
        <>
          <button type="button" className="sd-glass-pill" onClick={() => setNested(null)}>
            Back to race
          </button>
          {nested.kind === "runner" ? (
            <RunnerStatsView id={nested.id} />
          ) : nested.kind === "track" ? (
            <TrackBiasView target={nested} />
          ) : (
            <PersonStatsView target={nested} />
          )}
        </>
      ) : !data || !form ? (
        <DetailState error={error} retry={retry} />
      ) : (
        <>
          <header className="sd-detail-head">
            <span className="sd-micro">
              {(form.track ?? where.track).replace(/-/g, " ")} · Race {form.raceNumber}
            </span>
            <h2>{form.raceName ?? `Race ${form.raceNumber}`}</h2>
            <p className="sd-facts">
              {[
                usDistance(form.distance),
                raceSurface(form),
                form.raceClass,
                form.condition && form.condition !== form.raceClass ? form.condition : null,
                form.weather,
                hidePrize ? null : form.prizeMoney && /^\d+$/.test(form.prizeMoney)
                  ? `${Number(form.prizeMoney).toLocaleString("en-US")} prize money`
                  : form.prizeMoney,
                form.numberOfRunners !== null ? `${form.numberOfRunners} runners` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {raceConditions(form) ? <p className="sd-ff-conditions">{raceConditions(form)}</p> : null}
            <RaceMoneyPills race={form} prominent />
            {clock(form.startTime) && <p className="sd-post sd-num">{clock(form.startTime)} · {dateLabel(where.date, "short")}</p>}
            {form.abandoned && <span className="sd-pill is-off">Abandoned</span>}
            <p className="sd-ff-actions">
              <button
                type="button"
                className="sd-glass-pill"
                onClick={() =>
                  setNested({ kind: "track", slug: where.track, name: form.track ?? where.track, code: where.code, country: where.country })
                }
              >
                Track bias
              </button>
              <Link
                className="sd-glass-pill"
                to={`/pps/by-track?track=${encodeURIComponent(form.track || where.track)}&date=${encodeURIComponent(where.date)}`}
              >
                Past performances
              </Link>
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
            <button
              type="button"
              aria-pressed={view === "briefing"}
              onClick={() => {
                setView("briefing");
                loadBrief();
              }}
            >
              Briefing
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
                <Predictions
                  runners={data.predictions.runners}
                  nameOf={runner}
                />
              </>
            ) : (
              <p className="sd-muted">No model predictions for this race. The entries, links, and AI Race Briefing still use the stored card.</p>
            ))}

          {view === "briefing" && (
            <div className="sd-brief">
              {briefBusy && <p className="sd-muted" role="status">Loading the race briefing…</p>}
              {briefTimedOut && (
                <p className="sd-muted" role="status">
                  {BRIEFING_TIMEOUT_NOTICE}{" "}
                  <button type="button" className="cm-link" onClick={() => loadBrief(true)}>
                    Retry
                  </button>
                </p>
              )}
              {brief?.notice ? (
                <p className="sd-muted" role="status">
                  {brief.notice}
                </p>
              ) : null}
              {briefError && (
                <p className="sd-muted" role="alert">
                  {briefError}{" "}
                  {briefError.startsWith("Unlock Stayblz AI") ? <a href={AI_UNLOCK}>Open billing</a> : (
                    <button type="button" className="cm-link" onClick={() => { setBriefError(""); loadBrief(true); }}>Try again</button>
                  )}
                </p>
              )}
              {brief && (
                <>
                  <h3>{brief.title || "AI Race Briefing"}</h3>
                  {brief.summary && !brief.briefing?.structured ? <p>{brief.summary}</p> : null}
                  <RaceBriefView result={brief} />
                  {brief.briefing?.structured
                    ? null
                    : brief.sections.map((section) => (
                        <section key={section.label}>
                          <h4>{section.label}</h4>
                          <p>{section.body}</p>
                        </section>
                      ))}
                  <RaceBriefDisclosure result={brief} />
                </>
              )}
            </div>
          )}

          {view === "result" &&
            (data.results && data.results.placings.length ? (
              <>
                <p className="sd-muted">
                  {label(data.results.status)} result{data.results.revised && " (revised)"}
                </p>
                <div className={`sd-result-table${resultColumnFlags(data.results.placings).margin ? " has-margin" : ""}${resultColumnFlags(data.results.placings).startingPrice ? " has-sp" : ""}`}>
                  {(() => {
                    const columns = resultColumnFlags(data.results.placings);
                    const head = ["Fin", "#", "Runner", ...(columns.margin ? ["Margin"] : []), ...(columns.startingPrice ? ["SP"] : []), "Jockey"];
                    return (
                      <Table
                        head={head}
                        rows={[...data.results.placings]
                          .sort((a, b) => (a.scratched ? 1 : 0) - (b.scratched ? 1 : 0) || (a.position ?? 99) - (b.position ?? 99))
                          .map((p) => ({
                            key: `${p.number}-${p.name}`,
                            scratched: p.scratched,
                            cells: [
                              p.scratched ? "SCR" : (p.position ?? "—"),
                              <SaddleTowel program={p.number} />,
                              <>
                                {runner(p.name, p)}
                                <RunnerClaimTag race={form} runner={runnerPrice(p)} />
                              </>,
                              ...(columns.margin ? [hasMarginValue(p.margin) ? formatRaceMargin(p.margin) : "—"] : []),
                              ...(columns.startingPrice ? [hasStartingPrice(p.startingPrice) ? `$${Number(p.startingPrice).toFixed(2)}` : "—"] : []),
                              person("jockey", p.jockey),
                            ],
                          }))}
                      />
                    );
                  })()}
                </div>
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
  const lastRide = laterDay(s?.lastRide, data?.history?.lastRide);
  const bestLine = career ? careerBestLine(career) : null;
  const historyCoversSameRides =
    !!s &&
    !!data?.history &&
    s.rides === data.history.rides &&
    !!data.history.firstRide &&
    Date.parse(`${data.history.firstRide}T12:00:00Z`) < Date.now() - 30 * 24 * 60 * 60 * 1000;
  return (
    <>
      <header className="sd-detail-head">
        <span className="sd-track">{target.kind}</span>
        <h2>{formatPersonName(data?.name ?? target.name)}</h2>
        {career && (
          <p className="sd-facts">
            FormFav career: {n(career.totalStarts)} {career.totalStarts === 1 ? "start" : "starts"} · {n(career.totalWins)} {career.totalWins === 1 ? "win" : "wins"} · {pct(career.winRate)} win · {pct(career.placeRate)} place
          </p>
        )}
        {savedRacingNote(data) && (
          <p className={`sd-saved gx-glass${savedRacingWarns(data) ? " is-warn" : ""}`} role="status">
            {savedRacingNote(data)}
          </p>
        )}
        {data?.noStats && <p className="sd-facts">No career stats are on file for this person. Counts below are from races Stayblz already saved.</p>}
        {data?.countryConfirmed === false && <span className="sd-pill">Where this person rides is not confirmed</span>}
        {bestLine && <p className="sd-facts">{bestLine}</p>}
        {data?.ambiguous && <span className="sd-pill">Shared name: these stats may mix people</span>}
      </header>
      {data?.history && (
        <>
          <h3>Stayblz history (US &amp; Canada)</h3>
          <Facts
            items={[
              [target.kind === "jockey" ? "Stayblz history rides" : "Stayblz history runners", n(data.history.rides)],
              ["Wins", n(data.history.wins)],
              ["Top 3", n(data.history.places)],
              ["Tracks", n(data.history.tracks)],
              ["First", data.history.firstRide ? dateLabel(data.history.firstRide, "short") : "—"],
              ["Last", lastRide ? dateLabel(lastRide, "short") : "—"],
            ]}
          />
        </>
      )}
      {s && (
        <>
          <h3>US &amp; Canada, last 30 days</h3>
          {historyCoversSameRides ? (
            <p className="sd-muted">
              These last 30 days counts match Stayblz history from {dateLabel(data!.history!.firstRide!, "short")} to{" "}
              {lastRide ? dateLabel(lastRide, "short") : "the latest saved ride"}.
            </p>
          ) : null}
          <Facts
            items={[
              [target.kind === "jockey" ? "Last 30 days rides" : "Last 30 days runners", n(s.rides)],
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
          <div className="cm-error" role="alert">
            {error === "Not found." ? "No career record is on file under this name." : error}{" "}
            <button type="button" className="cm-link" onClick={retry}>
              Try again
            </button>
          </div>
        ) : error ? (
          <DetailState error={error} retry={retry} />
        ) : (
          <StayblzLoading label="Loading career stats…" />
        )
      ) : !career ? null : (
        <>
          <h3>Career by track</h3>
          <Table
            head={["Track", "Starts", "Wins", "Win", "Place"]}
            rows={mergeCareerTracks(career.tracks).map((r, i) => ({ key: `${r.venue}-${i}`, cells: [text(r.venue), ...rateCols(r)] }))}
            empty="Not enough data."
          />
          {(() => {
            const split = splitConditionRows(career.conditions);
            return (
              <>
                {split.track.length > 0 && (
                  <>
                    <h3>Track conditions</h3>
                    <Table
                      head={["Condition", "Starts", "Wins", "Win", "Place"]}
                      rows={mergeSplitRows(split.track, "condition").map((r, i) => ({ key: `${r.condition}-${i}`, cells: [text(r.condition), ...rateCols(r)] }))}
                    />
                  </>
                )}
                {split.race.length > 0 && (
                  <>
                    <h3>Race conditions</h3>
                    <Table
                      head={["Condition", "Starts", "Wins", "Win", "Place"]}
                      rows={mergeSplitRows(split.race, "condition").map((r, i) => ({ key: `${r.condition}-${i}`, cells: [text(r.condition), ...rateCols(r)] }))}
                    />
                  </>
                )}
              </>
            );
          })()}
        </>
      )}
    </>
  );
}

export type SheetCareer = { starts: number; wins: number; seconds: number; thirds: number };

function careerBits(starts: number, wins: number, seconds: number, thirds: number, winRate: number | null, placeRate: number | null) {
  return [
    countWord(starts, "start", "starts"),
    `${wins}-${seconds}-${thirds}`,
    winRate == null ? "" : `${pct(winRate)} win`,
    placeRate == null ? "" : `${pct(placeRate)} place`,
  ].filter(Boolean);
}

export function RunnerStatsView({ id, sheetCareer, hideSplits = false }: { id: number; sheetCareer?: SheetCareer | null; hideSplits?: boolean }) {
  const { data, error, retry } = useDetail(() => formFav.runner(id));
  if (!data) return hideSplits ? null : <DetailState error={error} retry={retry} />;
  const r = data.runner ?? {};
  const c = data.career ?? {};
  const formStarts = typeof c.totalStarts === "number" ? c.totalStarts : null;
  const useSheet = !!sheetCareer && (formStarts == null || sheetCareer.starts > formStarts);
  const sheetTop3 = sheetCareer ? sheetCareer.wins + sheetCareer.seconds + sheetCareer.thirds : 0;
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
          {[
            ...(useSheet && sheetCareer
              ? careerBits(
                  sheetCareer.starts,
                  sheetCareer.wins,
                  sheetCareer.seconds,
                  sheetCareer.thirds,
                  sheetCareer.starts ? sheetCareer.wins / sheetCareer.starts : null,
                  sheetCareer.starts ? sheetTop3 / sheetCareer.starts : null,
                )
              : [
                  countWord(c.totalStarts, "start", "starts"),
                  typeof c.wins === "number" && typeof c.seconds === "number" && typeof c.thirds === "number" ? `${c.wins}-${c.seconds}-${c.thirds}` : "",
                  `${pct(c.winRate as number | null)} win`,
                  `${pct(c.placeRate as number | null)} place`,
                ]),
            typeof r.lastRaceDate === "string" ? `last start ${dateLabel(r.lastRaceDate, "short")}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {!hideSplits && useSheet && formStarts != null && sheetCareer && formStarts < sheetCareer.starts ? (
          <p className="sd-muted">Distance and track splits below cover {countWord(formStarts, "start", "starts")} from Stayblz Racing Data.</p>
        ) : null}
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
      {hideSplits ? null : (
        <>
      <h3>Distances</h3>
      <RateSplit
        label="Distance"
        rows={mergeDistanceSplits(data.distances).map((d, i) => ({
          key: `${d.distanceLabel}-${i}`,
          name: text(d.distanceLabel),
          cells: rateCols(d),
          counts: [d.totalStarts, d.wins],
        }))}
        empty="Not enough data."
      />
      {data.venues && data.venues.length > 0 && (
        <>
          <h3>Tracks</h3>
          <RateSplit
            label="Track"
            rows={mergeCareerTracks(data.venues).map((v, i) => ({ key: `${v.venue}-${i}`, name: text(v.venue), cells: rateCols(v), counts: [v.totalStarts, v.wins] }))}
          />
        </>
      )}
      {(() => {
        const split = splitConditionRows(data.conditions);
        return (
          <>
            {split.track.length > 0 && (
              <>
                <h3>Track conditions</h3>
                <RateSplit
                  label="Condition"
                  rows={mergeSplitRows(split.track, "condition").map((v, i) => ({ key: `${v.condition}-${i}`, name: label(v.condition as string), cells: rateCols(v), counts: [v.totalStarts, v.wins] }))}
                />
              </>
            )}
            {split.race.length > 0 && (
              <>
                <h3>Race conditions</h3>
                <RateSplit
                  label="Race condition"
                  rows={mergeSplitRows(split.race, "condition").map((v, i) => ({ key: `${v.condition}-${i}`, name: label(v.condition as string), cells: rateCols(v), counts: [v.totalStarts, v.wins] }))}
                />
              </>
            )}
          </>
        );
      })()}
      {data.jockeys && data.jockeys.length > 0 && (
        <>
          <h3>Jockeys</h3>
          <RateSplit
            label="Jockey"
            rows={mergeSplitRows(data.jockeys, "jockeyName").map((v, i) => ({ key: `${v.jockeyName}-${i}`, name: text(v.jockeyName), cells: rateCols(v), counts: [v.totalStarts, v.wins] }))}
          />
        </>
      )}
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
        <h2>{(data.venue ?? target.name).replace(/-/g, " ")}</h2>
        <p className="sd-facts">
          {n(data.totalRaces)} races · expected win rate {pct(data.expectedWinRate)} · bias {label(data.biasStrength)}
        </p>
        <p className="sd-facts">
          Strongest PP {data.strongestBarrier ?? "—"} · weakest {data.weakestBarrier ?? "—"}
        </p>
      </header>
      <h3>Barriers</h3>
      <Table
        head={["PP", "Starts", "Wins", "Win", "Place", "Edge"]}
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

