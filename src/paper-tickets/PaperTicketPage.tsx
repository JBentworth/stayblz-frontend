import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { zoneDateInput } from "../appTime";
import { formFav, type Meeting } from "../components/stayblz-data/formfavApi";
import StatusPage from "../components/status/StatusPage";
import { useFeatureGate } from "../features/flags";
import { markRouteReady } from "../routeReady";
import { paperTicketCoachOpen } from "./access";
import {
  isAckRequired,
  isHiddenRoute,
  isSchemaPending,
  paperTicketError,
  paperTicketsApi,
  type RaceQuery,
} from "./api";
import { ACK_VERSION } from "./copy";
import PaperTicketDisclaimer from "./Disclaimer";
import { centsToDollarsInput, dollarsToCents, evLabel, hitRateLabel, missingText, moneyFromCents, pctFromProb, roiLabel } from "./format";
import { neededSelections, type AnalyzeResult, type BetType, type CoachResult, type PaperStats, type PaperStatus, type PaperTicket, type RaceSnapshot, type RunnerMath } from "./parse";
import "./paper-tickets.css";

type Tab = "coach" | "history";
type Phase = "loading" | "hidden" | "pending" | "ack" | "ready" | "error";

const BETS: { id: BetType; label: string }[] = [
  { id: "win", label: "Win" },
  { id: "place", label: "Place" },
  { id: "exacta", label: "Exacta" },
  { id: "trifecta", label: "Trifecta" },
  { id: "multi", label: "Multi-race" },
];

function meetingTrack(meeting: Meeting) {
  return meeting.track || meeting.slug || "";
}

function queryOf(meeting: Meeting, race: number): RaceQuery {
  return {
    date: meeting.date,
    track: meetingTrack(meeting),
    race,
    raceCode: meeting.raceCode,
    country: meeting.country || "us",
    timezone: meeting.timezone || "America/New_York",
  };
}

function overlayLabel(runner: RunnerMath) {
  if (runner.scratched) return "Scratched";
  if (runner.overlay === true) return "Overlay";
  if (runner.underlay === true) return "Underlay";
  if (runner.overlay == null && runner.underlay == null) return "Missing";
  return "Fair";
}

export default function PaperTicketPage() {
  const { flags, settled } = useFeatureGate();
  const open = paperTicketCoachOpen(flags);
  const [phase, setPhase] = useState<Phase>("loading");
  const [status, setStatus] = useState<PaperStatus | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("coach");
  const [ackChecked, setAckChecked] = useState(false);
  const [ackBusy, setAckBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    setError("");
    try {
      const next = await paperTicketsApi.status();
      setStatus(next);
      if (next.schemaPending) setPhase("pending");
      else if (next.ackRequired) setPhase("ack");
      else setPhase("ready");
    } catch (caught) {
      if (isHiddenRoute(caught)) {
        setPhase("hidden");
        return;
      }
      if (isSchemaPending(caught)) {
        setPhase("pending");
        return;
      }
      if (isAckRequired(caught)) {
        setPhase("ack");
        return;
      }
      setError(paperTicketError(caught).message);
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    markRouteReady();
  }, []);

  useEffect(() => {
    if (!settled) return;
    if (!open) {
      setPhase("hidden");
      return;
    }
    void loadStatus();
  }, [loadStatus, open, settled]);

  async function acceptAck() {
    if (!ackChecked || ackBusy) return;
    setAckBusy(true);
    setError("");
    try {
      await paperTicketsApi.saveAck(status?.ackVersion || ACK_VERSION);
      await loadStatus();
    } catch (caught) {
      if (isSchemaPending(caught)) setPhase("pending");
      else setError(paperTicketError(caught).message);
    } finally {
      setAckBusy(false);
    }
  }

  if (!settled || phase === "loading") {
    return (
      <div className="pt-page">
        <PaperTicketDisclaimer />
        <p role="status">Loading paper-ticket coaching…</p>
      </div>
    );
  }

  if (phase === "hidden" || !open) {
    return <StatusPage kind="not-found" />;
  }

  return (
    <div className="pt-page" data-testid="paper-ticket-page">
      <p className="pt-kicker">Paper tickets</p>
      <h1>Ticket coach</h1>
      <p className="pt-lede">Pick a race, read overlays and underlays from Stayblz numbers, then log a simulated paper ticket.</p>
      <PaperTicketDisclaimer />

      {phase === "pending" && (
        <section className="pt-card gx-glass" data-testid="paper-ticket-schema-pending">
          <h2>Paper-ticket coaching is not on this database yet</h2>
          <p>Ticket coaching isn't available yet. Check back after this feature is ready.</p>
        </section>
      )}

      {phase === "error" && (
        <section className="pt-card gx-glass">
          <p className="pt-error" role="alert">{error || "Paper-ticket coaching could not be loaded."}</p>
          <button type="button" className="pt-btn" onClick={() => void loadStatus()}>Try again</button>
        </section>
      )}

      {phase === "ack" && (
        <section className="pt-card gx-glass pt-ack" data-testid="paper-ticket-ack">
          <h2>Before you use paper-ticket coaching</h2>
          <p>{status?.ackText}</p>
          <label>
            <input type="checkbox" checked={ackChecked} onChange={(event) => setAckChecked(event.target.checked)} />
            <span>I understand and want to use simulated paper tickets.</span>
          </label>
          {error ? <p className="pt-error" role="alert">{error}</p> : null}
          <button type="button" className="pt-btn pt-btn-primary" disabled={!ackChecked || ackBusy} onClick={() => void acceptAck()}>
            {ackBusy ? "Saving…" : "Continue"}
          </button>
        </section>
      )}

      {phase === "ready" && (
        <>
          <div className="pt-tabs" role="tablist" aria-label="Paper-ticket coaching">
            <button type="button" role="tab" aria-selected={tab === "coach"} className={tab === "coach" ? "is-on" : ""} onClick={() => setTab("coach")}>
              Coach
            </button>
            <button type="button" role="tab" aria-selected={tab === "history"} className={tab === "history" ? "is-on" : ""} onClick={() => setTab("history")}>
              History
            </button>
          </div>
          {tab === "coach" ? <CoachPanel bankrollCents={status?.bankroll?.currentCents ?? null} onNeedAck={() => setPhase("ack")} /> : <HistoryPanel onNeedAck={() => setPhase("ack")} />}
        </>
      )}
    </div>
  );
}

function CoachPanel({ bankrollCents, onNeedAck }: { bankrollCents: number | null; onNeedAck: () => void }) {
  const today = zoneDateInput();
  const [date, setDate] = useState(today);
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);
  const [meetingKey, setMeetingKey] = useState("");
  const [raceNumber, setRaceNumber] = useState<number | "">("");
  const [snapshot, setSnapshot] = useState<RaceSnapshot | null>(null);
  const [betType, setBetType] = useState<BetType>("win");
  const [selections, setSelections] = useState<string[]>([]);
  const [toteOdds, setToteOdds] = useState<Record<string, string>>({});
  const [placeOdds, setPlaceOdds] = useState("");
  const [comboOdds, setComboOdds] = useState("");
  const [analyze, setAnalyze] = useState<AnalyzeResult | null>(null);
  const [coach, setCoach] = useState<CoachResult | null>(null);
  const [stake, setStake] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [legs, setLegs] = useState<{ track: string; date: string; raceNumber: number; program: string; odds: string | null }[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    setMeetings(null);
    formFav
      .meetings(
        { from: date, to: date, codes: ["gallops", "harness"], zones: ["America/New_York", "America/Los_Angeles"], countries: ["us", "ca"] },
        controller.signal,
      )
      .then((body) => {
        if (!controller.signal.aborted) setMeetings(body.meetings ?? []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMeetings([]);
      });
    return () => controller.abort();
  }, [date]);

  const meeting = useMemo(
    () => (meetings ?? []).find((row) => `${row.date}|${meetingTrack(row)}|${row.raceCode}` === meetingKey) ?? null,
    [meetingKey, meetings],
  );
  const races = meeting?.races.filter((race) => race.number != null && !race.abandoned) ?? [];

  useEffect(() => {
    if (!meeting || raceNumber === "") {
      setSnapshot(null);
      return;
    }
    let live = true;
    setBusy("race");
    setError("");
    setNote("");
    setAnalyze(null);
    setCoach(null);
    setSelections([]);
    paperTicketsApi
      .race(queryOf(meeting, raceNumber))
      .then((next) => {
        if (live) setSnapshot(next);
      })
      .catch((caught) => {
        if (!live) return;
        if (isAckRequired(caught)) onNeedAck();
        else setError(paperTicketError(caught).message);
        setSnapshot(null);
      })
      .finally(() => {
        if (live) setBusy("");
      });
    return () => {
      live = false;
    };
  }, [meeting, raceNumber, onNeedAck]);

  function toggleRunner(program: string, scratched: boolean) {
    if (scratched) return;
    setSelections((current) => {
      if (betType === "win" || betType === "place") return current[0] === program ? [] : [program];
      if (current.includes(program)) return current.filter((item) => item !== program);
      const need = neededSelections(betType);
      if (betType === "multi") return current;
      return current.length >= need ? [...current.slice(1), program] : [...current, program];
    });
  }

  function analyzeBody() {
    if (!meeting || raceNumber === "") return null;
    const filledTote = Object.fromEntries(Object.entries(toteOdds).filter(([, value]) => value.trim()));
    return {
      ...queryOf(meeting, raceNumber),
      betType,
      selections,
      toteOdds: Object.keys(filledTote).length ? filledTote : null,
      placeOdds: placeOdds.trim() || null,
      comboOdds: comboOdds.trim() || null,
    };
  }

  async function runAnalyze() {
    const body = analyzeBody();
    if (!body || (betType !== "multi" && selections.length < neededSelections(betType))) {
      setError("Pick the runners for this paper ticket first.");
      return;
    }
    setBusy("analyze");
    setError("");
    try {
      const next = await paperTicketsApi.analyze(body);
      setAnalyze(next);
      setCoach(null);
      if (next.kelly.stakeCents != null) setStake(centsToDollarsInput(next.kelly.stakeCents));
    } catch (caught) {
      if (isAckRequired(caught)) onNeedAck();
      else setError(paperTicketError(caught).message);
    } finally {
      setBusy("");
    }
  }

  async function runCoach() {
    const body = analyzeBody();
    if (!body || (betType !== "multi" && selections.length < neededSelections(betType))) {
      setError("Pick the runners for this paper ticket first.");
      return;
    }
    setBusy("coach");
    setError("");
    try {
      const next = await paperTicketsApi.coach(body);
      setCoach(next);
      setAnalyze(next);
      const suggested = next.coaching.structure.stakeCents ?? next.kelly.stakeCents;
      if (suggested != null) setStake(centsToDollarsInput(suggested));
      if (next.coaching.structure.selections.length) setSelections(next.coaching.structure.selections);
    } catch (caught) {
      if (isAckRequired(caught)) onNeedAck();
      else setError(paperTicketError(caught).message);
    } finally {
      setBusy("");
    }
  }

  function addMultiLeg() {
    if (!meeting || raceNumber === "" || !selections[0]) {
      setError("Pick a race and one win selection for this multi-race leg.");
      return;
    }
    const runner = snapshot?.runners.find((row) => row.program === selections[0]);
    setLegs((current) => [
      ...current,
      { track: meetingTrack(meeting), date: meeting.date, raceNumber, program: selections[0], odds: runner?.oddsUsed ?? null },
    ]);
    setSelections([]);
    setNote("Leg added. Pick the next race, then log the multi-race paper ticket.");
  }

  async function logTicket() {
    if (!meeting || raceNumber === "") return;
    const stakeCents = dollarsToCents(stake);
    if (stakeCents == null) {
      setError("Enter a stake. A suggested size is missing for this ticket.");
      return;
    }
    const chosen = betType === "multi" ? legs.map((leg) => leg.program) : selections;
    if (betType === "multi" && legs.length < 2) {
      setError("A multi-race paper ticket needs at least two legs.");
      return;
    }
    if (betType !== "multi" && chosen.length < neededSelections(betType)) {
      setError("Pick the runners for this paper ticket first.");
      return;
    }
    const runner = snapshot?.runners.find((row) => row.program === chosen[0]);
    setBusy("ticket");
    setError("");
    try {
      await paperTicketsApi.create({
        betType,
        stakeCents,
        date: meeting.date,
        track: meetingTrack(meeting),
        race: raceNumber,
        raceCode: meeting.raceCode,
        country: meeting.country || "us",
        selections: chosen,
        odds: runner?.oddsUsed ?? null,
        suggestionId: coach?.coaching.suggestionId ?? null,
        legs: betType === "multi" ? legs : [],
      });
      setNote("Paper ticket logged. No real-money wager was placed.");
    } catch (caught) {
      if (isAckRequired(caught)) onNeedAck();
      else setError(paperTicketError(caught).message);
    } finally {
      setBusy("");
    }
  }

  const shown = coach ?? analyze;
  const runners = shown?.runners ?? snapshot?.runners ?? [];

  return (
    <section className="pt-card gx-glass" data-testid="paper-ticket-coach">
      <h2>Pick a race</h2>
      <div className="pt-grid">
        <label className="pt-field">
          Date
          <input type="date" value={date} onChange={(event) => { setDate(event.target.value); setMeetingKey(""); setRaceNumber(""); setSnapshot(null); }} />
        </label>
        <label className="pt-field">
          Track
          <select
            value={meetingKey}
            onChange={(event) => {
              const nextKey = event.target.value;
              setMeetingKey(nextKey);
              const nextMeeting = (meetings ?? []).find((row) => `${row.date}|${meetingTrack(row)}|${row.raceCode}` === nextKey);
              const first = nextMeeting?.races.find((race) => race.number != null && !race.abandoned);
              setRaceNumber(first?.number ?? "");
              setSnapshot(null);
            }}
          >
            <option value="">{meetings == null ? "Loading tracks…" : meetings.length ? "Choose a track" : "No meetings on this date"}</option>
            {(meetings ?? []).map((row) => (
              <option key={`${row.date}|${meetingTrack(row)}|${row.raceCode}`} value={`${row.date}|${meetingTrack(row)}|${row.raceCode}`}>
                {meetingTrack(row)}
              </option>
            ))}
          </select>
          {meeting ? <span className="pt-picked">{meetingTrack(meeting)}</span> : null}
        </label>
        <label className="pt-field">
          Race
          <select value={raceNumber} onChange={(event) => setRaceNumber(event.target.value ? Number(event.target.value) : "")}>
            <option value="">Choose a race</option>
            {races.map((race) => (
              <option key={race.number ?? 0} value={race.number ?? ""}>
                Race {race.number}{race.name ? ` · ${race.name}` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      {busy === "race" ? <p role="status">Loading race…</p> : null}

      {snapshot && (
        <>
          <h2>
            {snapshot.race.track} · Race {missingText(snapshot.race.raceNumber)}
          </h2>
          <p className="pt-note">Prices and chances that are not on file are shown as Missing.</p>
          <div className="pt-actions" role="group" aria-label="Bet type">
            {BETS.map((bet) => (
              <button key={bet.id} type="button" className={`pt-chip${betType === bet.id ? " is-on" : ""}`} onClick={() => { setBetType(bet.id); setSelections([]); }}>
                {bet.label}
              </button>
            ))}
          </div>
          {(betType === "exacta" || betType === "trifecta") && (
            <label className="pt-field">
              Combo odds, if you have them
              <input value={comboOdds} onChange={(event) => setComboOdds(event.target.value)} placeholder="Leave blank if missing" />
            </label>
          )}
          {betType === "place" && (
            <label className="pt-field">
              Place odds, if you have them
              <input value={placeOdds} onChange={(event) => setPlaceOdds(event.target.value)} placeholder="Leave blank if missing" />
            </label>
          )}
          <div className="pt-runners">
            {runners.map((runner) => {
              const order = selections.indexOf(runner.program);
              return (
                <button
                  key={runner.program}
                  type="button"
                  className={`pt-runner${order >= 0 ? " is-on" : ""}${runner.scratched ? " is-scratched" : ""}`}
                  onClick={() => toggleRunner(runner.program, runner.scratched)}
                  disabled={runner.scratched}
                >
                  <span className="pt-prog">{runner.program}</span>
                  <strong>{runner.name}{order >= 0 ? ` · ${order + 1}` : ""}</strong>
                  <span className={`pt-tag${runner.underlay ? " is-under" : ""}${runner.overlay == null && !runner.scratched ? " is-missing" : ""}`}>{overlayLabel(runner)}</span>
                  <span className="pt-meta">
                    <span>Win {pctFromProb(runner.winProb)}</span>
                    <span>Place {pctFromProb(runner.placeProb)}</span>
                    <span>M/L {missingText(runner.morningLine)}</span>
                    <span>Tote {missingText(runner.toteOdds)}</span>
                    <span>EV {evLabel(runner.winEv)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <details>
            <summary>Optional tote board you typed</summary>
            <p className="pt-note">Stayblz does not invent tote prices. Leave a runner blank when the tote is missing.</p>
            <div className="pt-grid">
              {runners.filter((runner) => !runner.scratched).map((runner) => (
                <label key={runner.program} className="pt-field">
                  #{runner.program} tote
                  <input value={toteOdds[runner.program] ?? ""} onChange={(event) => setToteOdds((current) => ({ ...current, [runner.program]: event.target.value }))} />
                </label>
              ))}
            </div>
          </details>
          {snapshot.notes.length > 0 && (
            <ul>
              {snapshot.notes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <div className="pt-actions">
            <button type="button" className="pt-btn" disabled={!!busy} onClick={() => void runAnalyze()}>
              {busy === "analyze" ? "Reading numbers…" : "Show numbers"}
            </button>
            <button type="button" className="pt-btn pt-btn-primary" disabled={!!busy} onClick={() => void runCoach()}>
              {busy === "coach" ? "Coaching…" : "Coach this ticket"}
            </button>
            {betType === "multi" && (
              <button type="button" className="pt-btn" onClick={addMultiLeg}>Add multi-race leg</button>
            )}
          </div>
        </>
      )}

      {shown && (
        <section data-testid="paper-ticket-numbers">
          <h2>Stayblz numbers</h2>
          <div className="pt-stats">
            <div className="pt-stat"><b>{pctFromProb(shown.probability)}</b><span>Ticket probability</span></div>
            <div className="pt-stat"><b>{missingText(shown.decimalOdds)}</b><span>Decimal odds</span></div>
            <div className="pt-stat"><b>{evLabel(shown.ev)}</b><span>Expected value</span></div>
            <div className="pt-stat"><b>{moneyFromCents(shown.kelly.stakeCents)}</b><span>Suggested paper stake</span></div>
            <div className="pt-stat"><b>{moneyFromCents(shown.kelly.bankrollCents ?? bankrollCents)}</b><span>Simulated bankroll</span></div>
          </div>
          <p className="pt-note">{shown.kelly.reason || "Kelly sizing is missing until both a probability and a price are on file."}</p>
          {coach && (
            <div data-testid="paper-ticket-coaching">
              <h2>Coaching</h2>
              <p>{coach.coaching.explanation || "Missing"}</p>
              {coach.coaching.structure.why ? <p className="pt-note">{coach.coaching.structure.why}</p> : null}
            </div>
          )}
          <label className="pt-field">
            Paper stake
            <input value={stake} onChange={(event) => setStake(event.target.value)} inputMode="decimal" />
          </label>
          {betType === "multi" && legs.length > 0 && (
            <p className="pt-note">Legs: {legs.map((leg) => `${leg.track} R${leg.raceNumber} #${leg.program}`).join(" · ")}</p>
          )}
          <div className="pt-actions">
            <button type="button" className="pt-btn pt-btn-primary" disabled={busy === "ticket"} onClick={() => void logTicket()}>
              {busy === "ticket" ? "Logging…" : "Log paper ticket"}
            </button>
          </div>
        </section>
      )}

      {note ? <p className="pt-note" role="status">{note}</p> : null}
      {error ? <p className="pt-error" role="alert">{error}</p> : null}
      <p className="pt-note">
        Watch the race on <Link to="/stayblz-data">Entries &amp; Results</Link> or <Link to="/tv">Stayblz TV</Link>.
      </p>
    </section>
  );
}

function HistoryPanel({ onNeedAck }: { onNeedAck: () => void }) {
  const [stats, setStats] = useState<PaperStats | null>(null);
  const [tickets, setTickets] = useState<PaperTicket[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const [nextStats, nextTickets] = await Promise.all([paperTicketsApi.stats(), paperTicketsApi.list()]);
      setStats(nextStats);
      setTickets(nextTickets);
    } catch (caught) {
      if (isAckRequired(caught)) onNeedAck();
      else setError(paperTicketError(caught).message);
    }
  }, [onNeedAck]);

  useEffect(() => {
    void load();
  }, [load]);

  async function grade() {
    setBusy(true);
    try {
      await paperTicketsApi.grade();
      await load();
    } catch (caught) {
      setError(paperTicketError(caught).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pt-card gx-glass" data-testid="paper-ticket-history">
      <h2>Simulated results</h2>
      <div className="pt-stats">
        <div className="pt-stat"><b>{hitRateLabel(stats?.hitRate)}</b><span>Hit rate</span></div>
        <div className="pt-stat"><b>{roiLabel(stats?.roi)}</b><span>ROI</span></div>
        <div className="pt-stat"><b>{moneyFromCents(stats?.bankroll?.currentCents)}</b><span>Simulated bankroll</span></div>
        <div className="pt-stat"><b>{stats?.streak.kind ? `${stats.streak.length ?? "Missing"} ${stats.streak.kind}` : "Missing"}</b><span>Current streak</span></div>
        <div className="pt-stat"><b>{missingText(stats?.gradedTickets)}</b><span>Graded tickets</span></div>
        <div className="pt-stat"><b>{missingText(stats?.openTickets)}</b><span>Open tickets</span></div>
      </div>
      <h3>By bet type</h3>
      {stats && Object.keys(stats.byBetType).length === 0 ? <p>Missing</p> : null}
      <div className="pt-stats">
        {stats &&
          Object.entries(stats.byBetType).map(([bet, row]) => (
            <div className="pt-stat" key={bet}>
              <b>
                {missingText(row.hits)}/{missingText(row.tickets)}
              </b>
              <span>
                {bet} hits · ROI {roiLabel(row.roi)}
              </span>
            </div>
          ))}
      </div>
      <div className="pt-actions">
        <button type="button" className="pt-btn" disabled={busy} onClick={() => void grade()}>
          {busy ? "Grading…" : "Grade open tickets"}
        </button>
      </div>
      <h3>Paper tickets</h3>
      {tickets == null ? <p role="status">Loading tickets…</p> : null}
      {tickets && tickets.length === 0 ? <p>No paper tickets yet.</p> : null}
      <div className="pt-history">
        {(tickets ?? []).map((ticket) => (
          <article className="pt-ticket" key={ticket.id}>
            <strong>
              {ticket.betType} · {ticket.track} R{missingText(ticket.raceNumber)} · {ticket.selections.join("-") || "Missing"}
            </strong>
            <p>
              {ticket.status} · stake {moneyFromCents(ticket.stakeCents)} · ROI {roiLabel(ticket.roi)}
            </p>
            {ticket.gradeReason ? <p className="pt-note">{ticket.gradeReason}</p> : null}
          </article>
        ))}
      </div>
      {error ? <p className="pt-error" role="alert">{error}</p> : null}
    </section>
  );
}
