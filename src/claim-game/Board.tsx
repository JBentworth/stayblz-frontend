import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { afterShellBadgeIdle } from "../shellIdle";
import { useSearchParams } from "react-router-dom";
import { zoneDateInput } from "../appTime";
import { ApiError } from "../api";
import { StayblzLoading } from "../components/StartupLoader";
import { DATA_TIMEOUT_MS, loadError } from "../components/load/useTimedLoad";
import { rememberListReturn, useRestoreListScroll } from "../listReturn";
import { markRouteReady } from "../routeReady";
import { claimApi, consentRequired, isMissingRoute, paymentRequired } from "./api";
import { prefetchRaceEntriesBoard, raceEntriesQueryFromSearch } from "./raceEntriesPrefetch";
import PickCard, { AuctionSales, BlackTypeBlock, UpcomingRace, ValueMeter, claimPill } from "./PickCard";
import { breedingUpsideBadge, identityMeta } from "./parse";
import RaceEntries from "./RaceEntries";
import { OptionalClaimToggle } from "./EntryFilters";
import type { OptionalClaimFilter } from "./raceEntryRules";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import TrackTrainers from "./TrackTrainers";
import TrainerLine from "./TrainerLine";
import { claimHorseFromEntry } from "./trainerCard";
import ScoutRulesBar from "./ScoutRulesBar";
import {
  attachWatchPicks,
  profileHref,
  publishedLabel,
  statusTarget,
  watchCreateBody,
  watchFor,
  type ClaimEntry,
  type PipelineStatus,
  type WatchItem,
} from "./parse";
import {
  PICK_WINDOWS,
  emptyTodayCopy,
  emptyTodayFallbackCopy,
  readPickWindow,
  shouldFallbackTodayToWeek,
  weekLabel,
  windowLabel,
  windowTabLabel,
  type PickWindow,
  type WeeklyPicks,
} from "./picks";
import {
  DEFAULT_SCOUT_RULES,
  activeRuleChips,
  applyScoutRules,
  enrichPicksFromApi,
  loosenRule,
  matchCountLabel,
  readStoredScoutRules,
  removeScoutRule,
  sameScoutRules,
  scoutRulesActive,
  writeStoredScoutRules,
  type RankedPick,
  type ScoutBoard,
  type ScoutRuleId,
  type ScoutRules,
} from "./scoutRules";

const TARGET_STATUSES: { status: PipelineStatus; label: string }[] = [
  { status: "watching", label: "Watching" },
  { status: "shortlisted", label: "Targeting" },
  { status: "claimed", label: "Claimed" },
  { status: "dismissed", label: "Passed" },
];

function countdown(entry: ClaimEntry): string {
  if (!entry.postTime.includes("T")) return "";
  const at = Date.parse(entry.postTime);
  if (!Number.isFinite(at)) return "";
  const minutes = Math.round((at - Date.now()) / 60000);
  if (minutes < 0) return "Posted";
  if (minutes < 60) return `${minutes} min to post`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ${minutes % 60}m to post`;
  return `${Math.floor(hours / 24)}d to post`;
}

function blankBoard(picks: ClaimEntry[]): ScoutBoard {
  return {
    picks: picks.map((entry) => ({ ...entry, matchType: "exact" as const, missedRules: [] })),
    nearMisses: [],
    exactCount: picks.length,
    closestCount: 0,
    rulesSummary: [],
    mostRestrictiveRule: null,
    mostRestrictiveLabel: "",
    hint: "",
  };
}

function boardFromWeekly(weekly: WeeklyPicks, rules: ScoutRules): ScoutBoard {
  const nearMisses = weekly.nearMisses ?? [];
  const pool = weekly.pool.length ? weekly.pool : [...weekly.picks, ...nearMisses];
  if (!scoutRulesActive(rules)) return blankBoard(weekly.picks.slice(0, 20));
  const hasServerMatch = weekly.picks.some((pick) => pick.matchType === "exact" || pick.matchType === "closest") || nearMisses.length > 0;
  if (!hasServerMatch && pool.length) return applyScoutRules(pool, rules, 20);
  return enrichPicksFromApi(
    weekly.picks,
    rules,
    {
      rulesSummary: weekly.rulesSummary,
      exactCount: weekly.exactCount,
      closestCount: weekly.closestCount,
      mostRestrictiveRule: weekly.mostRestrictiveRule,
      mostRestrictiveLabel: weekly.mostRestrictiveLabel,
      hint: weekly.hint,
    },
    pool,
    20,
    nearMisses,
  );
}

function raceDay(entry: ClaimEntry): string {
  return /^(\d{4}-\d{2}-\d{2})/.exec(entry.raceDate)?.[1] ?? "";
}

function isPastRace(entry: ClaimEntry, today = zoneDateInput()): boolean {
  const day = raceDay(entry);
  return Boolean(day && day < today);
}

export default function Board({ onPayment, onConsentRequired }: { onPayment: (href: string) => void; onConsentRequired?: () => void }) {
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("tab");
  const tab = rawTab === "targets" || rawTab === "watchlist" ? "targets" : rawTab === "entries" ? "entries" : "picks";
  const [dayWindow, setDayWindow] = useState<PickWindow>(() => readPickWindow(params.get("window")) || "today");
  const [picks, setPicks] = useState<WeeklyPicks | null>(null);
  const [board, setBoard] = useState<ScoutBoard>(blankBoard([]));
  const [rules, setRules] = useState<ScoutRules>(() => readStoredScoutRules());
  const [draft, setDraft] = useState<ScoutRules>(() => readStoredScoutRules());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [watch, setWatch] = useState<WatchItem[] | null>(null);
  const [watchMissing, setWatchMissing] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState("");
  const [rulesBusy, setRulesBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [openNotes, setOpenNotes] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [nearOpen, setNearOpen] = useState(false);
  const [weekFallback, setWeekFallback] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [paintedWindow, setPaintedWindow] = useState<PickWindow | "">("");
  const [weekPool, setWeekPool] = useState<ClaimEntry[]>([]);
  const [optionalClaim, setOptionalClaim] = useState<OptionalClaimFilter>("all");
  const picksAbort = useRef<AbortController | null>(null);
  useRestoreListScroll(tab === "picks" && !loading && board.picks.length > 0);

  function pickSources(): ClaimEntry[] {
    const extra = [...weekPool, ...(picks?.pool ?? []), ...(picks?.nearMisses ?? []), ...board.nearMisses];
    return extra.length ? [...board.picks, ...extra] : board.picks;
  }

  function withPicks(list: WatchItem[] | null): WatchItem[] | null {
    if (!list) return list;
    return attachWatchPicks(list, pickSources());
  }

  async function reloadWatch() {
    try {
      const list = await claimApi.watchlist();
      if (list) {
        setWatch(withPicks(list));
        setWatchMissing(false);
      } else setWatchMissing(true);
    } catch (reason) {
      if (isMissingRoute(reason)) setWatchMissing(true);
    }
  }

  async function loadPicks(nextRules: ScoutRules, nextWindow: PickWindow = dayWindow) {
    picksAbort.current?.abort();
    const controller = new AbortController();
    picksAbort.current = controller;
    setLoading(true);
    setError("");
    setSlow(false);
    const slowTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) setSlow(true);
    }, DATA_TIMEOUT_MS);
    try {
      // Keep waiting past the old 8s cutoff so a slow but successful picks read can still open the board.
      let weekly = await claimApi.picks(20, nextRules, controller.signal, nextWindow);
      if (controller.signal.aborted) return;
      let fellBack = false;
      if (weekly && shouldFallbackTodayToWeek(nextWindow, weekly) && weekly.picks.length === 0) {
        const week = await claimApi.picks(20, nextRules, controller.signal, "week");
        if (controller.signal.aborted) return;
        if (week) {
          weekly = week;
          fellBack = true;
        }
      } else if (weekly && shouldFallbackTodayToWeek(nextWindow, weekly) && weekly.picks.length > 0) {
        fellBack = true;
      }
      if (!weekly) {
        setPicks(null);
        setBoard(blankBoard([]));
        setWeekFallback(false);
        setPaintedWindow("");
        return;
      }
      setPicks(weekly);
      setBoard(boardFromWeekly(weekly, nextRules));
      setWeekFallback(fellBack);
      setPaintedWindow(nextWindow);
      if (nextWindow === "week" || fellBack) setWeekPool(weekly.pool.length ? weekly.pool : weekly.picks);
    } catch (reason: unknown) {
      if (controller.signal.aborted) return;
      if (consentRequired(reason)) {
        onConsentRequired?.();
        return;
      }
      const href = paymentRequired(reason);
      if (href) {
        onPayment(href);
        return;
      }
      setError(loadError(reason, reason instanceof ApiError && reason.code === "timeout"));
    } finally {
      window.clearTimeout(slowTimer);
      if (!controller.signal.aborted) {
        setLoading(false);
        setSlow(false);
      }
    }
  }

  useEffect(() => {
    let gone = false;
    const boot = new AbortController();
    const local = readStoredScoutRules();
    const firstPicks = loadPicks(local, dayWindow);
    void firstPicks.finally(() => {
      if (!gone) markRouteReady();
    });
    (async () => {
      let next = local;
      try {
        const remote = await claimApi.preferences(boot.signal);
        if (remote) {
          next = remote;
          writeStoredScoutRules(remote);
        }
      } catch {
        /* Keep local rules when preferences are unavailable. */
      }
      if (gone || boot.signal.aborted) return;
      setRules(next);
      setDraft(next);
      if (!sameScoutRules(next, local)) await loadPicks(next, dayWindow);
      if (gone || boot.signal.aborted) return;
      await firstPicks;
      if (gone || boot.signal.aborted) return;
      if (tab === "targets" || tab === "entries") await reloadWatch();
      else {
        afterShellBadgeIdle(() => {
          if (!gone) void reloadWatch();
        });
      }
    })();
    return () => {
      gone = true;
      boot.abort();
      picksAbort.current?.abort();
    };
  }, [onPayment, onConsentRequired]);

  useEffect(() => {
    setWatch((current) => (current ? attachWatchPicks(current, pickSources()) : current));
  }, [board.picks, board.nearMisses, picks]);

  useEffect(() => {
    if (tab !== "targets" && tab !== "entries") return;
    if (watch !== null || watchMissing) return;
    void reloadWatch();
  }, [tab, watch, watchMissing]);

  useEffect(() => {
    if (tab !== "targets" || weekPool.length) return;
    let gone = false;
    void claimApi.picks(20, rules, undefined, "week").then((weekly) => {
      if (gone || !weekly) return;
      setWeekPool(weekly.pool.length ? weekly.pool : weekly.picks);
    }).catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [tab, weekPool.length, rules]);

  useLayoutEffect(() => {
    void prefetchRaceEntriesBoard(raceEntriesQueryFromSearch(params));
  }, [params]);

  function warmEntries() {
    void prefetchRaceEntriesBoard(raceEntriesQueryFromSearch(params));
  }

  function setTab(next: "picks" | "entries" | "targets") {
    if (next === "entries") warmEntries();
    const copy = new URLSearchParams(params);
    if (next === "picks") copy.delete("tab");
    else copy.set("tab", next);
    setParams(copy, { replace: true });
  }

  function chooseWindow(next: PickWindow) {
    if (next === dayWindow && !loading) return;
    setDayWindow(next);
    const copy = new URLSearchParams(params);
    if (next === "today") copy.delete("window");
    else copy.set("window", next);
    setParams(copy, { replace: true });
    void loadPicks(rules, next);
  }

  function applyWatch(saved: WatchItem | null) {
    if (!saved) return;
    setWatch((current) => {
      const next = [...(current ?? [])];
      const index = next.findIndex((item) => item.id === saved.id);
      if (index >= 0) next[index] = saved;
      else next.push(saved);
      return attachWatchPicks(next, board.picks);
    });
  }

  async function saveWatch(entry: ClaimEntry, patch: Record<string, unknown>) {
    const current = watchFor(entry, watch ?? []);
    const saved = current ? await claimApi.patchWatch(current.id, patch) : await claimApi.addWatch(watchCreateBody(entry, patch));
    applyWatch(saved);
    await reloadWatch();
  }

  async function onWatch(entry: ClaimEntry, on: boolean) {
    setBusy(entry.id);
    setActionError("");
    try {
      const current = watchFor(entry, watch ?? []);
      if (!on) {
        if (current) {
          await claimApi.removeWatch(current.id);
          setWatch((list) => (list ?? []).filter((item) => item.id !== current.id));
        }
        return;
      }
      await saveWatch(entry, { postTimeAlert: true, alertBeforePost: true, alertDayOf: true, alertMinutesBefore: 10 });
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "That watch could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function onAlert(item: WatchItem, on: boolean) {
    setBusy(item.id);
    setActionError("");
    try {
      const saved = await claimApi.patchWatch(item.id, { postTimeAlert: on, alertBeforePost: on });
      if (saved) applyWatch({ ...saved, postTimeAlert: saved.postTimeAlert });
      else {
        setWatch((current) => (current ?? []).map((row) => (row.id === item.id ? { ...row, postTimeAlert: on } : row)));
      }
      await reloadWatch();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "That alert could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function onRemove(item: WatchItem) {
    setActionError("");
    setWatch((current) => (current ?? []).filter((row) => row.id !== item.id));
    try {
      await claimApi.removeWatch(item.id);
    } catch (reason) {
      setWatch((current) => (current ?? []).some((row) => row.id === item.id) ? current : [...(current ?? []), item]);
      setActionError(reason instanceof Error ? reason.message : "That target could not be removed.");
    }
  }

  async function onStatus(item: WatchItem, status: PipelineStatus) {
    setBusy(item.id);
    setActionError("");
    try {
      const saved = await claimApi.patchBrief(statusTarget(item.entry), { status });
      const body = saved && typeof saved === "object" ? (saved as { brief?: { status?: string; reviewStatus?: string } }) : null;
      const nextStatus = (body?.brief?.status || body?.brief?.reviewStatus || status) as PipelineStatus;
      setWatch((current) =>
        (current ?? []).map((row) =>
          row.id === item.id ? { ...row, entry: { ...row.entry, status: nextStatus } } : row,
        ),
      );
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "That status could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function saveNotes(item: WatchItem) {
    setBusy(item.id);
    setActionError("");
    try {
      const saved = await claimApi.patchWatch(item.id, { notes: drafts[item.id] ?? item.notes });
      applyWatch(saved);
      await reloadWatch();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Those notes could not be saved.");
    } finally {
      setBusy("");
    }
  }

  async function commitRules(next: ScoutRules) {
    setRulesBusy(true);
    setActionError("");
    writeStoredScoutRules(next);
    setRules(next);
    setDraft(next);
    try {
      const saved = await claimApi.savePreferences(next);
      if (saved) {
        writeStoredScoutRules(saved);
        setRules(saved);
        setDraft(saved);
        await loadPicks(saved);
        return;
      }
      await loadPicks(next);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Scout rules were saved on this device only.");
      await loadPicks(next);
    } finally {
      setRulesBusy(false);
    }
  }

  const rows: RankedPick[] = board.picks.filter((entry) => (
    optionalClaim === "all"
    || (optionalClaim === "optional" && entry.isOptionalClaiming)
    || (optionalClaim === "straight" && !entry.isOptionalClaiming)
  ));
  const nearMisses: RankedPick[] = (board.nearMisses ?? []).filter((entry) => (
    optionalClaim === "all"
    || (optionalClaim === "optional" && entry.isOptionalClaiming)
    || (optionalClaim === "straight" && !entry.isOptionalClaiming)
  ));
  const rulesOn = scoutRulesActive(rules);
  const ruleChips = activeRuleChips(rules);
  const matchCount = rows.length;
  const updated = picks?.updatedAt ? publishedLabel(picks.updatedAt) : "";
  const range = weekFallback ? weekLabel(picks) : windowLabel(picks);
  const windowsOn = Boolean(picks?.windowsSupported);
  const todayEmpty = windowsOn && dayWindow === "today" && picks?.todayPickCount === 0 && !weekFallback;
  const showPicks = !loading && paintedWindow === dayWindow;
  const tomorrowCount = picks?.tomorrowPickCount ?? picks?.windows?.tomorrow.pickCount ?? 0;
  const weekCount = picks?.weekPickCount ?? picks?.windows?.week.pickCount ?? 0;

  function resetRules() {
    const blank = { ...DEFAULT_SCOUT_RULES, sexes: DEFAULT_SCOUT_RULES.sexes.slice() };
    setDraft(blank);
    setNearOpen(false);
    void commitRules(blank);
  }

  function dropRule(id: ScoutRuleId) {
    const next = removeScoutRule(rules, id);
    setDraft(next);
    setNearOpen(false);
    void commitRules(next);
  }

  return (
    <div className="cg-picks">
      <header className="cg-picks-head">
        <p className="cg-micro">Claim Game</p>
        <h2>Top 20 Value Picks of the Week</h2>
        <p className="cg-picks-week">
          {weekFallback ? <span>{emptyTodayFallbackCopy(picks)}</span> : range ? <span>{range}</span> : null}
          {updated ? <span className="cg-updated">Updated {updated}</span> : null}
        </p>
      </header>
      <div className="cg-tabs" role="tablist" aria-label="Claim Game">
        <button type="button" className="cg-tab" role="tab" aria-selected={tab === "picks"} onClick={() => setTab("picks")}>
          Top 20 Picks
        </button>
        <button
          type="button"
          className="cg-tab"
          role="tab"
          aria-selected={tab === "entries"}
          onPointerDown={warmEntries}
          onMouseEnter={warmEntries}
          onClick={() => setTab("entries")}
        >
          Race Entries
        </button>
        <button type="button" className="cg-tab" role="tab" aria-selected={tab === "targets"} onClick={() => setTab("targets")}>
          My Targets
          {watch && watch.length > 0 ? <span className="cg-tab-count">{watch.length}</span> : null}
        </button>
      </div>

      {tab === "picks" && windowsOn ? (
        <div className="cg-day-toggle" role="tablist" aria-label="Pick day">
          {PICK_WINDOWS.map((row) => (
            <button
              key={row.id}
              type="button"
              className="cg-day-tab"
              role="tab"
              aria-selected={dayWindow === row.id}
              disabled={loading}
              onClick={() => chooseWindow(row.id)}
            >
              {windowTabLabel(row.id, picks)}
            </button>
          ))}
        </div>
      ) : null}

      {tab === "picks" ? (
        <OptionalClaimToggle value={optionalClaim} onChange={setOptionalClaim} />
      ) : null}

      {tab === "picks" ? (
        <ScoutRulesBar
          rules={rules}
          draft={draft}
          onDraft={setDraft}
          open={rulesOpen}
          onOpen={setRulesOpen}
          busy={rulesBusy || loading}
          hint={tab === "picks" && rulesOn && board.mostRestrictiveLabel ? `Relaxing '${board.mostRestrictiveLabel}' opens up more picks.` : ""}
          mostRestrictiveId={board.mostRestrictiveRule}
          mostRestrictiveLabel={board.mostRestrictiveLabel}
          onApply={() => void commitRules(draft)}
          onReset={resetRules}
          onLoosen={() => {
            if (!board.mostRestrictiveRule) return;
            const next = loosenRule(rules, board.mostRestrictiveRule);
            setDraft(next);
            void commitRules(next);
          }}
        />
      ) : null}

      {actionError ? <p className="cg-alert" role="alert">{actionError}</p> : null}
      {tab === "targets" ? (
        <section className="cg-targets" aria-labelledby="cg-targets-title">
          <h3 id="cg-targets-title">My Targets</h3>
          {watchMissing ? (
            <p className="cg-copy">Your targets aren't on this server yet. Nothing is added for you.</p>
          ) : watch && watch.length === 0 ? (
            <p className="cg-copy">No targets yet. Watch &amp; Alert on a pick saves that horse here.</p>
          ) : (
            <>
              <ol className="cg-target-list">
                {(watch ?? []).filter((item) => !isPastRace(item.entry)).map((item) => {
                  const entry = item.entry;
                  const status = TARGET_STATUSES.some((row) => row.status === entry.status) ? entry.status : "watching";
                  const notesOpen = openNotes === item.id;
                  return (
                    <li key={item.id} className="cg-target gx-glass">
                      <div className="cg-target-top">
                        <strong>{item.horseName}</strong>
                        {identityMeta(entry) ? <p className="cg-pick-meta"><span className="cg-pick-sex">{identityMeta(entry)}</span>{breedingUpsideBadge(entry) ? <span className="cg-pick-age">{breedingUpsideBadge(entry)}</span> : null}</p> : null}
                        <HorsePedigreeLine horse={entry} wrap />
                        <span className="cg-status-pill">{TARGET_STATUSES.find((row) => row.status === status)?.label ?? "Watching"}</span>
                        {claimPill(entry) ? <span className="cg-claim-pill">{claimPill(entry)}</span> : null}
                      </div>
                      {countdown(entry) ? <p className="cg-pick-strip">{countdown(entry)}</p> : null}
                      <ValueMeter entry={entry} shownClaimLabel={claimPill(entry)} />
                      <AuctionSales entry={entry} />
                      <BlackTypeBlock entry={entry} />
                      <UpcomingRace entry={entry} hideTrainer={Boolean(entry.trainer.trim())} />
                      {entry.isOptionalClaiming ? <p className="cg-chip is-caution">{entry.optionalClaimNote}</p> : null}
                      <TrainerLine entry={entry} />
                      {entry.track ? <TrackTrainers track={entry.track} horse={claimHorseFromEntry({ ...entry, profilePath: profileHref(entry) })} /> : null}
                      <button
                        type="button"
                        className={`cg-watch${item.postTimeAlert ? " is-on" : ""}`}
                        aria-pressed={item.postTimeAlert}
                        disabled={busy === item.id}
                        onClick={() => void onAlert(item, !item.postTimeAlert)}
                      >
                        {item.postTimeAlert ? "Alert on · day of and 10 min before post" : "Alert off · day of and 10 min before post"}
                      </button>
                      <div className="cg-status-row" role="group" aria-label={`Claim status for ${item.horseName}`}>
                        {TARGET_STATUSES.map((row) => (
                          <button
                            key={row.status}
                            type="button"
                            className="cg-status-btn"
                            aria-pressed={status === row.status}
                            disabled={busy === item.id}
                            onClick={() => void onStatus(item, row.status)}
                          >
                            {row.label}
                          </button>
                        ))}
                      </div>
                      <div className="cg-pick-actions">
                        <button type="button" className="cg-quiet-link" aria-expanded={notesOpen} onClick={() => setOpenNotes(notesOpen ? "" : item.id)}>
                          Barn and vet notes
                        </button>
                        <button type="button" className="cg-quiet-link" disabled={busy === item.id} onClick={() => void onRemove(item)}>
                          Remove
                        </button>
                      </div>
                      {notesOpen ? (
                        <div className="cg-notes">
                          <label>
                            Notes
                            <textarea
                              value={drafts[item.id] ?? item.notes}
                              onChange={(event) => setDrafts((prev) => ({ ...prev, [item.id]: event.target.value }))}
                            />
                          </label>
                          <button type="button" className="cg-watch" disabled={busy === item.id} onClick={() => void saveNotes(item)}>
                            Save notes
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
              {(watch ?? []).some((item) => isPastRace(item.entry)) ? (
                <details className="cg-past-targets" open={pastOpen} onToggle={(event) => setPastOpen((event.target as HTMLDetailsElement).open)}>
                  <summary>Past races</summary>
                  <ol className="cg-target-list">
                    {(watch ?? []).filter((item) => isPastRace(item.entry)).map((item) => (
                      <li key={item.id} className="cg-target gx-glass">
                        <div className="cg-target-top">
                          <strong>{item.horseName}</strong>
                          {identityMeta(item.entry) ? <p className="cg-pick-meta"><span className="cg-pick-sex">{identityMeta(item.entry)}</span></p> : null}
                          <HorsePedigreeLine horse={item.entry} wrap />
                          {claimPill(item.entry) ? <span className="cg-claim-pill">{claimPill(item.entry)}</span> : null}
                        </div>
                        <ValueMeter entry={item.entry} shownClaimLabel={claimPill(item.entry)} />
                        <BlackTypeBlock entry={item.entry} />
                        <UpcomingRace entry={item.entry} />
                        <AuctionSales entry={item.entry} />
                      </li>
                    ))}
                  </ol>
                </details>
              ) : null}
            </>
          )}
        </section>
      ) : tab === "entries" ? (
        <RaceEntries watch={watch} busy={busy} onWatch={onWatch} onPayment={onPayment} onConsentRequired={onConsentRequired} />
      ) : loading || !showPicks ? (
        <StayblzLoading label={slow ? "Still loading this week's picks…" : "Loading this week's picks…"} />
      ) : error ? (
        <section className="cg-empty gx-glass cg-error" role="alert">
          <p className="cg-copy">{error}</p>
          <button type="button" className="cg-go" onClick={() => void loadPicks(rules)}>Retry</button>
        </section>
      ) : (
        <>
          {rulesOn ? (
            <div className="cg-active-rules gx-glass" aria-label="Active scout rules">
              <p className="cg-match-count" role="status">{matchCountLabel(matchCount)}</p>
              <ul className="cg-rule-chips">
                {ruleChips.map((chip) => (
                  <li key={chip.id}>
                    <button
                      type="button"
                      className="cg-rule-chip"
                      aria-label={`Remove ${chip.label}`}
                      disabled={rulesBusy || loading}
                      onClick={() => dropRule(chip.id)}
                    >
                      <span>{chip.label}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="cg-scout-reset" disabled={rulesBusy || loading} onClick={resetRules}>
                Reset
              </button>
            </div>
          ) : null}

          {rows.length === 0 ? (
            <section className="cg-empty gx-glass">
              {todayEmpty ? (
                <>
                  <h3>No claiming picks today</h3>
                  <p className="cg-copy">{emptyTodayCopy(picks?.nextActiveRacingDate ?? null)}</p>
                  <div className="cg-empty-jumps">
                    {tomorrowCount > 0 ? (
                      <button type="button" className="cg-go" onClick={() => chooseWindow("tomorrow")}>
                        See Tomorrow
                      </button>
                    ) : null}
                    {weekCount > 0 ? (
                      <button type="button" className="cg-quiet" onClick={() => chooseWindow("week")}>
                        See This Week
                      </button>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  <h3>{rulesOn ? matchCountLabel(matchCount) : "No picks published yet"}</h3>
                  <p className="cg-copy">
                    {rulesOn
                      ? "No horse on this week's board matches every Scout Rule. Reset the rules to see the full list."
                      : picks?.emptyReason || "This week's value picks will appear here once they are published."}
                  </p>
                </>
              )}
              {rulesOn ? (
                <button type="button" className="cg-go" disabled={rulesBusy || loading} onClick={resetRules}>
                  Reset rules
                </button>
              ) : null}
            </section>
          ) : (
            <ol
              className="cg-pick-list"
              onClickCapture={(event) => {
                const link = (event.target as HTMLElement | null)?.closest("a");
                if (!link) return;
                const item = link.closest("li");
                rememberListReturn(item?.id ?? "");
              }}
            >
              {rows.map((entry, index) => (
                <li key={entry.id} id={`cg-pick-${entry.id}`}>
                  <PickCard
                    entry={entry}
                    rank={entry.standoutRank ?? index + 1}
                    watch={watchFor(entry, watch ?? [])}
                    busy={busy === entry.id}
                    matchType={entry.matchType}
                    missedRules={entry.missedRules}
                    onWatch={(on) => void onWatch(entry, on)}
                  />
                </li>
              ))}
            </ol>
          )}

          {rulesOn && nearMisses.length ? (
            <section className="cg-near-misses">
              <button
                type="button"
                className="cg-near-toggle"
                aria-expanded={nearOpen}
                onClick={() => setNearOpen((open) => !open)}
              >
                {nearOpen
                  ? `Hide ${nearMisses.length} near miss${nearMisses.length === 1 ? "" : "es"}`
                  : `Show ${nearMisses.length} near miss${nearMisses.length === 1 ? "" : "es"}`}
              </button>
              {nearOpen ? (
                <ol className="cg-pick-list cg-near-list">
                  {nearMisses.map((entry, index) => (
                    <li key={entry.id}>
                      <PickCard
                        entry={entry}
                        rank={entry.standoutRank ?? index + 1}
                        watch={watchFor(entry, watch ?? [])}
                        busy={busy === entry.id}
                        matchType="closest"
                        missedRules={entry.missedRules}
                        onWatch={(on) => void onWatch(entry, on)}
                      />
                    </li>
                  ))}
                </ol>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
