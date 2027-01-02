import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { afterShellBadgeIdle } from "../shellIdle";
import { useSearchParams } from "react-router-dom";
import { zoneDateInput } from "../appTime";
import { ApiError } from "../api";
import { StayblzLoading } from "../components/StartupLoader";
import { DATA_TIMEOUT_MS, loadError } from "../components/load/useTimedLoad";
import { compareBoardRank } from "./rankDisplay";
import { rememberListReturn, useRestoreListScroll } from "../listReturn";
import { markRouteReady } from "../routeReady";
import { claimApi, consentRequired, isMissingRoute, paymentRequired, peekClaimPicks, peekClaimWatchlist } from "./api";
import { prefetchRaceEntriesBoard, raceEntriesQueryFromSearch } from "./raceEntriesPrefetch";
import PickCard from "./PickCard";
import RaceEntries from "./RaceEntries";
import { OptionalClaimToggle } from "./EntryFilters";
import { readOptionalClaim } from "./raceEntryRules";
import ScoutRulesBar from "./ScoutRulesBar";
// My Targets cards (TargetCard) render the shared HorsePedigreeLine under each horse name.
import TargetCard from "./TargetCard";
import {
  attachWatchPicks,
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
  firstNonEmptyPickWindow,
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
  ruleLabel,
  sameScoutRules,
  scoutRulesActive,
  writeStoredScoutRules,
  type RankedPick,
  type ScoutBoard,
  type ScoutRuleId,
  type ScoutRules,
} from "./scoutRules";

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
  const [dayWindow, setDayWindow] = useState<PickWindow>(() => readPickWindow(params.get("window")) || "week");
  const [pickSort, setPickSort] = useState<"rank" | "date" | "name">("rank");
  const storedRules = readStoredScoutRules();
  const storedWindow = readPickWindow(params.get("window")) || "week";
  const storedPicks = peekClaimPicks(storedRules, storedWindow);
  const [picks, setPicks] = useState<WeeklyPicks | null>(storedPicks);
  const [board, setBoard] = useState<ScoutBoard>(() => (storedPicks ? boardFromWeekly(storedPicks, storedRules) : blankBoard([])));
  const [rules, setRules] = useState<ScoutRules>(() => storedRules);
  const [draft, setDraft] = useState<ScoutRules>(() => storedRules);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [watch, setWatch] = useState<WatchItem[] | null>(() => peekClaimWatchlist());
  const [watchMissing, setWatchMissing] = useState(false);
  const [error, setError] = useState("");
  const [savedRefresh, setSavedRefresh] = useState(false);
  const [loading, setLoading] = useState(!storedPicks);
  const picksRetry = useRef(0);
  const picksRetryTimer = useRef(0);
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState("");
  const [rulesBusy, setRulesBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [openNotes, setOpenNotes] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [nearOpen, setNearOpen] = useState(false);
  const [nearDismissedOnEmpty, setNearDismissedOnEmpty] = useState(false);
  const [weekFallback, setWeekFallback] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [paintedWindow, setPaintedWindow] = useState<PickWindow | "">(storedPicks ? storedWindow : "");
  const [weekPool, setWeekPool] = useState<ClaimEntry[]>([]);
  const optionalClaim = readOptionalClaim(params);
  const picksAbort = useRef<AbortController | null>(null);
  const dayWindowRef = useRef<PickWindow>(dayWindow);
  const userChoseWindow = useRef(false);
  dayWindowRef.current = dayWindow;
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
      const held = peekClaimWatchlist();
      const list = await claimApi.watchlist({ background: Boolean(held), refresh: Boolean(held) });
      if (list) {
        setWatch(withPicks(list));
        setWatchMissing(false);
      } else setWatchMissing(true);
    } catch (reason) {
      if (isMissingRoute(reason)) setWatchMissing(true);
    }
  }

  async function loadPicks(
    nextRules: ScoutRules,
    nextWindow: PickWindow = dayWindow,
    options: { autoFallback?: boolean; refresh?: boolean } = {},
  ) {
    picksAbort.current?.abort();
    const controller = new AbortController();
    picksAbort.current = controller;
    const cachedPicks = peekClaimPicks(nextRules, nextWindow);
    const keepShowing = Boolean(picks) || Boolean(cachedPicks);
    if (!keepShowing) setLoading(true);
    if (keepShowing && cachedPicks && !picks) {
      setPicks(cachedPicks);
      setBoard(boardFromWeekly(cachedPicks, nextRules));
      setPaintedWindow(nextWindow);
    }
    setError("");
    setSlow(false);
    const slowTimer = window.setTimeout(() => {
      if (!controller.signal.aborted) setSlow(true);
    }, DATA_TIMEOUT_MS);
    let timedOut = false;
    const giveUp = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        timedOut = true;
        controller.abort();
      }
    }, 20_000);
    try {
      // Keep waiting past the old 8s cutoff so a slow but successful picks read can still open the board.
      let weekly = await claimApi.picks(20, nextRules, controller.signal, nextWindow, { refresh: options.refresh === true, background: keepShowing });
      if (controller.signal.aborted) return;
      let resolvedWindow: PickWindow = nextWindow;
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
      } else if (options.autoFallback && nextWindow !== "today" && weekly && weekly.picks.length === 0) {
        const fallbackWindow = firstNonEmptyPickWindow(nextWindow, weekly);
        if (fallbackWindow) {
          const alt = await claimApi.picks(20, nextRules, controller.signal, fallbackWindow);
          if (controller.signal.aborted) return;
          if (alt) {
            weekly = alt;
            resolvedWindow = fallbackWindow;
            setDayWindow(fallbackWindow);
            const copy = new URLSearchParams(params);
            if (fallbackWindow === "today") copy.delete("window");
            else copy.set("window", fallbackWindow);
            setParams(copy, { replace: true });
          }
        }
      }
      if (!weekly) {
        setPicks(null);
        setBoard(blankBoard([]));
        setWeekFallback(false);
        setPaintedWindow(nextWindow);
        setError("This week's picks couldn't be loaded.");
        return;
      }
      setPicks(weekly);
      setBoard(boardFromWeekly(weekly, nextRules));
      setWeekFallback(fellBack);
      setPaintedWindow(resolvedWindow);
      setSavedRefresh(false);
      picksRetry.current = 0;
      setNearDismissedOnEmpty(false);
      if (resolvedWindow === "week" || fellBack) setWeekPool(weekly.pool.length ? weekly.pool : weekly.picks);
    } catch (reason: unknown) {
      if (controller.signal.aborted) {
        if (timedOut) {
          const held = picks ?? cachedPicks ?? peekClaimPicks(nextRules, nextWindow);
          if (held && held.picks.length > 0) {
            setPicks(held);
            setBoard(boardFromWeekly(held, nextRules));
            setPaintedWindow(nextWindow);
            setSavedRefresh(true);
            setError("");
          } else {
            setError("This is taking too long to load.");
            setPaintedWindow(nextWindow);
          }
        }
        return;
      }
      if (consentRequired(reason)) {
        onConsentRequired?.();
        return;
      }
      const href = paymentRequired(reason);
      if (href) {
        onPayment(href);
        return;
      }
      const held = picks ?? cachedPicks ?? peekClaimPicks(nextRules, nextWindow);
      if (held && held.picks.length > 0) {
        setPicks(held);
        setBoard(boardFromWeekly(held, nextRules));
        setPaintedWindow(nextWindow);
        setSavedRefresh(true);
        setError("");
        const delay = Math.min(8_000, 1_000 * 2 ** picksRetry.current);
        picksRetry.current += 1;
        window.clearTimeout(picksRetryTimer.current);
        picksRetryTimer.current = window.setTimeout(() => {
          void loadPicks(nextRules, nextWindow, { refresh: true });
        }, delay);
      } else {
        setSavedRefresh(false);
        setError(loadError(reason, reason instanceof ApiError && reason.code === "timeout"));
        setPaintedWindow(nextWindow);
      }
    } finally {
      window.clearTimeout(slowTimer);
      window.clearTimeout(giveUp);
      if (picksAbort.current === controller) {
        setLoading(false);
        setSlow(false);
      }
    }
  }

  useEffect(() => {
    let gone = false;
    const boot = new AbortController();
    const local = readStoredScoutRules();
    const firstPicks = loadPicks(local, dayWindowRef.current, { autoFallback: !userChoseWindow.current, refresh: Boolean(storedPicks) });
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
      if (!sameScoutRules(next, local)) await loadPicks(next, dayWindowRef.current, { autoFallback: !userChoseWindow.current });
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
  }, [board.picks, board.nearMisses, picks, weekPool]);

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

  function chooseOptionalClaim(next: "all" | "straight" | "optional") {
    const copy = new URLSearchParams(params);
    if (next === "all") copy.delete("optionalClaim");
    else copy.set("optionalClaim", next);
    setParams(copy, { replace: true });
    setNearDismissedOnEmpty(false);
  }

  function chooseWindow(next: PickWindow) {
    if (next === dayWindow && !loading) return;
    userChoseWindow.current = true;
    dayWindowRef.current = next;
    setDayWindow(next);
    const copy = new URLSearchParams(params);
    if (next === "today") copy.delete("window");
    else copy.set("window", next);
    setParams(copy, { replace: true });
    setNearDismissedOnEmpty(false);
    void loadPicks(rules, next, { autoFallback: false });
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
  )).slice().sort((left, right) => {
    if (pickSort === "date") return (left.raceDate || "").localeCompare(right.raceDate || "") || left.horseName.localeCompare(right.horseName);
    if (pickSort === "name") return left.horseName.localeCompare(right.horseName);
    return compareBoardRank(left, right);
  });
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
  const todayCount = picks?.todayPickCount ?? picks?.windows?.today.pickCount ?? 0;
  const tomorrowCount = picks?.tomorrowPickCount ?? picks?.windows?.tomorrow.pickCount ?? 0;
  const weekCount = picks?.weekPickCount ?? picks?.windows?.week.pickCount ?? 0;
  const optionalFilteredAll = optionalClaim !== "all" && board.picks.length > 0 && rows.length === 0;
  const relaxRuleId: ScoutRuleId | null = board.mostRestrictiveRule ?? (rulesOn ? ruleChips[0]?.id ?? null : null);
  const relaxRuleLabel = board.mostRestrictiveLabel || (relaxRuleId ? ruleLabel(relaxRuleId, rules) : "");
  const closestPicks: RankedPick[] = nearMisses.length
    ? nearMisses
    : (rows.length === 0 && optionalClaim !== "all" ? (board.nearMisses ?? []) : []);
  const showClosestOnEmpty = rows.length === 0 && rulesOn && closestPicks.length > 0;
  const nearExpanded = showClosestOnEmpty ? !nearDismissedOnEmpty : nearOpen;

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
        <OptionalClaimToggle value={optionalClaim} onChange={chooseOptionalClaim} />
      ) : null}
      {tab === "picks" ? (
        <div className="cg-entries-bar cg-pick-sort">
          <label>
            Sort
            <select value={pickSort} onChange={(event) => setPickSort(event.target.value as "rank" | "date" | "name")}>
              <option value="rank">Stayblz Score</option>
              <option value="date">Race date</option>
              <option value="name">Horse name</option>
            </select>
          </label>
        </div>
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
          ) : watch == null ? (
            <StayblzLoading label="Loading your targets…" />
          ) : watch.length === 0 ? (
            <p className="cg-copy">No targets yet. Watch &amp; Alert on a pick saves that horse here.</p>
          ) : (
            <>
              <ol className="cg-target-list">
                {(watch ?? []).filter((item) => !isPastRace(item.entry)).map((item) => (
                  <TargetCard
                    key={item.id}
                    item={item}
                    busy={busy === item.id}
                    notesOpen={openNotes === item.id}
                    notesDraft={drafts[item.id] ?? item.notes}
                    onAlert={(on) => void onAlert(item, on)}
                    onStatus={(status) => void onStatus(item, status)}
                    onToggleNotes={() => setOpenNotes(openNotes === item.id ? "" : item.id)}
                    onNotesDraft={(value) => setDrafts((prev) => ({ ...prev, [item.id]: value }))}
                    onSaveNotes={() => void saveNotes(item)}
                    onRemove={() => void onRemove(item)}
                  />
                ))}
              </ol>
              {(watch ?? []).some((item) => isPastRace(item.entry)) ? (
                <details className="cg-past-targets" open={pastOpen} onToggle={(event) => setPastOpen((event.target as HTMLDetailsElement).open)}>
                  <summary>Past races</summary>
                  <ol className="cg-target-list">
                    {(watch ?? []).filter((item) => isPastRace(item.entry)).map((item) => (
                      <TargetCard
                        key={item.id}
                        item={item}
                        busy={busy === item.id}
                        notesOpen={openNotes === item.id}
                        notesDraft={drafts[item.id] ?? item.notes}
                        onAlert={(on) => void onAlert(item, on)}
                        onStatus={(status) => void onStatus(item, status)}
                        onToggleNotes={() => setOpenNotes(openNotes === item.id ? "" : item.id)}
                        onNotesDraft={(value) => setDrafts((prev) => ({ ...prev, [item.id]: value }))}
                        onSaveNotes={() => void saveNotes(item)}
                        onRemove={() => void onRemove(item)}
                      />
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
          <button type="button" className="cg-go" onClick={() => void loadPicks(rules, dayWindow, { refresh: true })}>Retry</button>
        </section>
      ) : (
        <>
          {savedRefresh ? <p className="cg-copy" role="status">Showing saved picks — refreshing</p> : null}
          {!savedRefresh && picks?.stale ? <p className="cg-copy" role="status">Updating…</p> : null}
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
                </>
              ) : optionalFilteredAll ? (
                <>
                  <h3>{optionalClaim === "straight" ? "No straight claiming picks here" : "No optional claiming picks here"}</h3>
                  <p className="cg-copy">
                    {optionalClaim === "straight" ? "Straight claiming" : "Optional claiming"} filtered out{" "}
                    {board.picks.length} {board.picks.length === 1 ? "pick" : "picks"} on this board.
                  </p>
                </>
              ) : rulesOn ? (
                <>
                  <h3>{matchCountLabel(matchCount)}</h3>
                  <p className="cg-copy">
                    {dayWindow === "tomorrow" && (weekCount > 0 || todayCount > 0)
                      ? "No horse running tomorrow matches every Scout Rule. Jump to an active day or relax a rule below."
                      : dayWindow === "today" && weekCount > 0
                        ? "No horse running today matches every Scout Rule. View This Week or relax a rule below."
                        : "No horse on this week's board matches every Scout Rule. Relax a rule or reset to see the full list."}
                  </p>
                </>
              ) : (
                <>
                  <h3>{dayWindow === "tomorrow" ? "No claiming picks tomorrow" : "No picks published yet"}</h3>
                  <p className="cg-copy">
                    {dayWindow === "tomorrow" && (weekCount > 0 || todayCount > 0)
                      ? "No claiming picks are scheduled for tomorrow. Jump to Today or This Week for active picks."
                      : picks?.emptyReason || "This week's value picks will appear here once they are published."}
                  </p>
                </>
              )}
              <div className="cg-empty-jumps">
                {optionalFilteredAll ? (
                  <button type="button" className="cg-go" onClick={() => chooseOptionalClaim("all")}>
                    Show All claiming ({board.picks.length})
                  </button>
                ) : null}
                {windowsOn && dayWindow !== "week" && weekCount > 0 ? (
                  <button type="button" className={optionalFilteredAll ? "cg-quiet" : "cg-go"} onClick={() => chooseWindow("week")}>
                    View This Week ({weekCount})
                  </button>
                ) : null}
                {windowsOn && dayWindow !== "today" && todayCount > 0 ? (
                  <button type="button" className="cg-quiet" onClick={() => chooseWindow("today")}>
                    View Today ({todayCount})
                  </button>
                ) : null}
                {windowsOn && dayWindow !== "tomorrow" && tomorrowCount > 0 ? (
                  <button type="button" className={todayEmpty ? "cg-go" : "cg-quiet"} onClick={() => chooseWindow("tomorrow")}>
                    View Tomorrow ({tomorrowCount})
                  </button>
                ) : null}
                {rulesOn && relaxRuleId && relaxRuleLabel ? (
                  <button
                    type="button"
                    className="cg-quiet"
                    disabled={rulesBusy || loading}
                    onClick={() => {
                      const next = loosenRule(rules, relaxRuleId);
                      setDraft(next);
                      setNearOpen(false);
                      void commitRules(next);
                    }}
                  >
                    Relax &lsquo;{relaxRuleLabel}&rsquo;
                  </button>
                ) : null}
                {rulesOn ? (
                  <button
                    type="button"
                    className={optionalFilteredAll || (windowsOn && (weekCount > 0 || todayCount > 0 || tomorrowCount > 0)) ? "cg-quiet" : "cg-go"}
                    disabled={rulesBusy || loading}
                    onClick={resetRules}
                  >
                    Reset rules
                  </button>
                ) : null}
              </div>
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
                    rank={index + 1}
                    poolSize={rows.length}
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

          {rulesOn && closestPicks.length ? (
            <section className="cg-near-misses" aria-label={showClosestOnEmpty ? "Closest picks outside your Scout Rules" : "Near misses"}>
              {showClosestOnEmpty ? (
                <div className="cg-closest-head">
                  <h3 className="cg-closest-title">Closest picks (outside your Scout Rules)</h3>
                  <button
                    type="button"
                    className="cg-near-toggle"
                    aria-expanded={nearExpanded}
                    onClick={() => setNearDismissedOnEmpty((dismissed) => !dismissed)}
                  >
                    {nearExpanded
                      ? `Hide ${closestPicks.length} near miss${closestPicks.length === 1 ? "" : "es"}`
                      : `Show ${closestPicks.length} near miss${closestPicks.length === 1 ? "" : "es"}`}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="cg-near-toggle"
                  aria-expanded={nearExpanded}
                  onClick={() => setNearOpen((open) => !open)}
                >
                  {nearExpanded
                    ? `Hide ${closestPicks.length} near miss${closestPicks.length === 1 ? "" : "es"}`
                    : `Show ${closestPicks.length} near miss${closestPicks.length === 1 ? "" : "es"}`}
                </button>
              )}
              {nearExpanded ? (
                <ol className="cg-pick-list cg-near-list">
                  {closestPicks.map((entry, index) => (
                    <li key={entry.id}>
                      <PickCard
                        entry={entry}
                        rank={index + 1}
                        poolSize={closestPicks.length}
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
