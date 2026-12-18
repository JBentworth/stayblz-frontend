import { useEffect, useId, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { claimApi, isMissingRoute, paymentRequired } from "./api";
import ScoutCard, { type NoteDraft } from "./ScoutCard";
import {
  BREEDING_FILTERS,
  DEFAULT_FILTERS,
  PRICE_TIERS,
  RISK_FILTERS,
  SEX_FILTERS,
  SORTS,
  STATUS_FILTERS,
  VALUE_SIGNALS,
  coverageLine,
  dashboardKpis,
  dateChipLabel,
  emptyCopy,
  filtersActive,
  groupByDisplayTier,
  kpiText,
  latestReportAt,
  matchTracked,
  passesFilters,
  publishedLabel,
  raceDates,
  sortClaimEntries,
  splitBreeding,
  watchCreateBody,
  watchFor,
  type ClaimBoard,
  type ClaimEntry,
  type ClaimReport,
  type Filters,
  type PipelineStatus,
  type RiskFlag,
  type TrackedHorse,
  type ValueSignal,
  type WatchItem,
} from "./parse";

type TrackState = { id: string; alertsOn: boolean };

function toggleSignal(current: ValueSignal[], id: ValueSignal): ValueSignal[] {
  return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
}

function toggleRisk(current: RiskFlag[], id: RiskFlag): RiskFlag[] {
  return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
}

function GlassList({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((option) => option.value === value)?.label ?? "Choose";
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <div className={`cg-field cg-menu${open ? " is-open" : ""}`} ref={root}>
      <span className="cg-micro" id={`${listId}-label`}>{label}</span>
      <button type="button" className="cg-menu-btn" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((next) => !next)}>
        {current}
      </button>
      {open ? (
        <ul id={listId} className="gx-glass" role="listbox" aria-labelledby={`${listId}-label`}>
          {options.map((option) => (
            <li key={option.value || "all"}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export default function Board({ onPayment }: { onPayment: (href: string) => void }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "watchlist" ? "watchlist" : "board";
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [stallion, setStallion] = useState("");
  const [applied, setApplied] = useState<Filters>(DEFAULT_FILTERS);
  const [ready, setReady] = useState(false);
  const [board, setBoard] = useState<ClaimBoard | null>(null);
  const [boardError, setBoardError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tracks, setTracks] = useState<string[]>([]);
  const [watch, setWatch] = useState<WatchItem[] | null>(null);
  const [watchMissing, setWatchMissing] = useState(false);
  const [horses, setHorses] = useState<TrackedHorse[]>([]);
  const [tracked, setTracked] = useState<Record<string, TrackState>>({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reports, setReports] = useState<ClaimReport[] | null>(null);
  const [reportId, setReportId] = useState("");
  const [search, setSearch] = useState("");
  const [openGeldings, setOpenGeldings] = useState<Record<string, boolean>>({});
  const [overrides, setOverrides] = useState<Record<string, { status?: PipelineStatus; managerNotes?: string }>>({});
  const boardGen = useRef(0);
  const payRef = useRef(onPayment);
  payRef.current = onPayment;

  useEffect(() => {
    let gone = false;
    claimApi.profile().then((profile) => {
      if (gone || !profile) return;
      setFilters(profile.filters);
      setStallion(profile.filters.targetStallion);
      setApplied(profile.filters);
    }).catch(() => undefined).finally(() => {
      if (!gone) setReady(true);
    });
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setApplied({ ...filters, targetStallion: stallion }), 280);
    return () => window.clearTimeout(timer);
  }, [filters, stallion]);

  useEffect(() => {
    if (!ready) return;
    const mine = ++boardGen.current;
    setLoading(true);
    const report = reports?.find((item) => item.id === reportId) ?? null;
    const embedded = report?.board ?? null;
    if (embedded) {
      setBoard(embedded);
      setBoardError("");
      setTracks((prev) => [...new Set([...prev, ...embedded.tracks])].sort((a, b) => a.localeCompare(b)));
      setLoading(false);
      return;
    }
    claimApi.board(applied, reportId).then((next) => {
      if (mine !== boardGen.current) return;
      setBoard(next);
      setBoardError("");
      if (next) setTracks((prev) => [...new Set([...prev, ...next.tracks])].sort((a, b) => a.localeCompare(b)));
    }).catch((error: unknown) => {
      if (mine !== boardGen.current) return;
      const href = paymentRequired(error);
      if (href) {
        payRef.current(href);
        return;
      }
      if (isMissingRoute(error)) setBoard(null);
      else setBoardError(error instanceof Error ? error.message : "The claiming board could not be loaded.");
    }).finally(() => {
      if (mine === boardGen.current) setLoading(false);
    });
  }, [applied, ready, reportId, reports]);

  async function reloadWatch() {
    try {
      const list = await claimApi.watchlist();
      if (list) {
        setWatch(list);
        setWatchMissing(false);
      } else setWatchMissing(true);
    } catch (error) {
      if (isMissingRoute(error)) setWatchMissing(true);
    }
  }

  useEffect(() => {
    let gone = false;
    claimApi.reports().then((list) => {
      if (gone || !list) return;
      setReports(list);
      setReportId((current) => current || list[0]?.id || "");
    }).catch(() => {
      if (!gone) setReports([]);
    });
    claimApi.watchlist().then((list) => {
      if (gone) return;
      if (list) setWatch(list);
      else setWatchMissing(true);
    }).catch((error: unknown) => {
      if (!gone && isMissingRoute(error)) setWatchMissing(true);
    });
    claimApi.virtualList().then((list) => {
      if (!gone && list) setHorses(list);
    }).catch(() => undefined);
    return () => {
      gone = true;
    };
  }, []);

  function setTab(next: "board" | "watchlist") {
    const copy = new URLSearchParams(params);
    if (next === "watchlist") copy.set("tab", "watchlist");
    else copy.delete("tab");
    setParams(copy, { replace: true });
  }

  async function saveProfile() {
    setSaving(true);
    setSaveError("");
    setNotice("");
    const next = { ...filters, targetStallion: stallion };
    try {
      await claimApi.saveProfile(next);
      setNotice("Scouting profile saved.");
    } catch (error) {
      if (isMissingRoute(error)) setSaveError("Scouting profiles aren't saved on this server yet. These filters stay on this screen until you leave.");
      else setSaveError(error instanceof Error ? error.message : "The scouting profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function saveWatch(entry: ClaimEntry, patch: Record<string, unknown>) {
    const current = watchFor(entry, watch ?? []);
    if (current) await claimApi.patchWatch(current.id, patch);
    else await claimApi.addWatch(watchCreateBody(entry, patch));
    await reloadWatch();
  }

  async function onWatch(entry: ClaimEntry, on: boolean) {
    setBusy(entry.id);
    try {
      await saveWatch(entry, { postTimeAlert: on });
    } finally {
      setBusy("");
    }
  }

  async function onSaveNotes(entry: ClaimEntry, draft: NoteDraft) {
    setBusy(entry.id);
    try {
      await saveWatch(entry, {
        stallionCrossNote: draft.stallionCrossNote,
        salesChecked: draft.salesChecked,
        vetChecked: draft.vetChecked,
        notes: draft.notes,
        postTimeAlert: watchFor(entry, watch ?? [])?.postTimeAlert === true,
      });
    } finally {
      setBusy("");
    }
  }

  function present(entry: ClaimEntry): ClaimEntry {
    const extra = overrides[entry.id];
    if (!extra) return entry;
    return { ...entry, status: extra.status ?? entry.status, managerNotes: extra.managerNotes ?? entry.managerNotes };
  }

  async function onStatus(entry: ClaimEntry, status: PipelineStatus) {
    const id = entry.briefId || entry.scoutBrief?.id || entry.id;
    setBusy(entry.id);
    try {
      await claimApi.patchBrief(id, { status });
      setOverrides((prev) => ({ ...prev, [entry.id]: { ...prev[entry.id], status } }));
    } finally {
      setBusy("");
    }
  }

  async function onManagerNotes(entry: ClaimEntry, managerNotes: string) {
    const id = entry.briefId || entry.scoutBrief?.id || entry.id;
    setBusy(entry.id);
    try {
      await claimApi.patchBrief(id, { managerNotes, barnNotes: managerNotes });
      setOverrides((prev) => ({ ...prev, [entry.id]: { ...prev[entry.id], managerNotes } }));
    } finally {
      setBusy("");
    }
  }

  async function onTrack(entry: ClaimEntry) {
    setBusy(entry.id);
    try {
      const result = await claimApi.track(entry);
      setTracked((prev) => ({ ...prev, [entry.id]: result }));
    } finally {
      setBusy("");
    }
  }

  function trackState(entry: ClaimEntry): TrackState | null {
    if (tracked[entry.id]) return tracked[entry.id];
    const id = matchTracked(entry, horses);
    return id ? { id, alertsOn: true } : null;
  }

  const entries = (board?.tiers.flatMap((tier) => tier.entries) ?? []).map(present);
  const viewFilters = { ...filters, targetStallion: stallion };
  const visible = sortClaimEntries(entries.filter((entry) => passesFilters(entry, viewFilters, search)), viewFilters.sort);
  const standoutMatches = (board?.standouts ?? []).map(present).filter((entry) => passesFilters(entry, viewFilters, search));
  const standouts = viewFilters.sort === "report" ? standoutMatches : sortClaimEntries(standoutMatches, viewFilters.sort);
  const dates = raceDates(entries);
  const filtered = filtersActive(viewFilters, search);
  const empty = emptyCopy(board?.emptyReason ?? "", filtered);
  const selectedReport = reports?.find((item) => item.id === reportId) ?? null;
  const trackedCount = entries.filter((entry) => trackState(entry)).length;
  const kpis = dashboardKpis(selectedReport, entries, trackedCount, latestReportAt(reports ?? [], entries));
  const reportOptions = [{ value: "", label: reports && reports.length === 0 ? "No report yet" : "Choose a report" }, ...(reports ?? []).map((report) => ({ value: report.id, label: report.label }))];
  const missingBoard = !loading && !boardError && !board;
  const noRows = !loading && !boardError && board !== null && visible.length === 0;
  const trackOptions = [{ value: "", label: "All tracks" }, ...tracks.map((track) => ({ value: track, label: track }))];

  function renderRows(rows: ClaimEntry[], keyPrefix: string) {
    return (
      <ol className="cg-list">
        {rows.map((entry, index) => {
          const item = watchFor(entry, watch ?? []);
          const state = trackState(entry);
          return (
            <li key={`${keyPrefix}-${entry.id}-${index}`}>
              <ScoutCard
                entry={entry}
                watch={item}
                trackedId={state?.id ?? ""}
                alertsOn={state?.alertsOn !== false}
                busy={busy === entry.id}
                showSavedNotes={Boolean(item?.notes || item?.stallionCrossNote)}
                onWatch={(on) => onWatch(entry, on)}
                onSaveNotes={(draft) => onSaveNotes(entry, draft)}
                onTrack={() => onTrack(entry)}
                onStatus={(status) => onStatus(entry, status)}
                onManagerNotes={(notes) => onManagerNotes(entry, notes)}
              />
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <>
      <div className="cg-tabs" role="tablist" aria-label="Claim Game">
        <button type="button" className="cg-tab" role="tab" aria-selected={tab === "board"} onClick={() => setTab("board")}>Board</button>
        <button type="button" className="cg-tab" role="tab" aria-selected={tab === "watchlist"} onClick={() => setTab("watchlist")}>
          Watchlist
          {watch && watch.length > 0 ? <span className="cg-tab-count">{watch.length}</span> : null}
        </button>
      </div>
      {tab === "watchlist" ? (
        <section className="cg-tier gx-glass" aria-labelledby="cg-watch-title">
          <h2 id="cg-watch-title">Claim Watchlist</h2>
          {watchMissing ? (
            <div className="cg-empty">
              <h3>Watchlist not published yet</h3>
              <p className="cg-copy">Your Claim Watchlist isn't on this server yet. Horses you mark will show up here once that list is published. Nothing is added for you.</p>
            </div>
          ) : watch && watch.length === 0 ? (
            <div className="cg-empty">
              <h3>Nothing saved yet</h3>
              <p className="cg-copy">Your Claim Watchlist is empty. Watch &amp; Alert on a scout card saves that horse here and turns on a post-time alert.</p>
            </div>
          ) : (
            <ol className="cg-list">
              {(watch ?? []).map((item) => {
                const fromBoard = entries.find((entry) => entry.id === item.entryId || entry.horseName.toLowerCase() === item.horseName.toLowerCase());
                const entry = fromBoard ? { ...item.entry, ...fromBoard, id: item.entry.id || fromBoard.id, scoutBrief: item.entry.scoutBrief ?? fromBoard.scoutBrief } : item.entry;
                const state = trackState(entry);
                return (
                  <li key={item.id}>
                      <ScoutCard
                        entry={entry}
                        watch={item}
                        trackedId={state?.id ?? ""}
                        alertsOn={state?.alertsOn !== false}
                        busy={busy === entry.id}
                        showSavedNotes
                        onWatch={(on) => onWatch(entry, on)}
                        onSaveNotes={(draft) => onSaveNotes(entry, draft)}
                        onTrack={() => onTrack(entry)}
                        onStatus={(status) => onStatus(entry, status)}
                        onManagerNotes={(notes) => onManagerNotes(entry, notes)}
                      />
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      ) : (
        <>
          <section className="cg-kpis" aria-label="Claimers report summary">
            <div className="cg-kpi gx-glass"><span className="cg-micro">Claimers scouted</span><strong>{kpiText(kpis.claimersScouted)}</strong></div>
            <div className="cg-kpi gx-glass"><span className="cg-micro">Races / horses scanned</span><strong>{kpis.racesScanned == null && kpis.horsesScanned == null ? "—" : `${kpiText(kpis.racesScanned)} / ${kpiText(kpis.horsesScanned)}`}</strong></div>
            <div className="cg-kpi gx-glass"><span className="cg-micro">Shortlisted</span><strong>{kpiText(kpis.shortlisted)}</strong></div>
            <div className="cg-kpi gx-glass"><span className="cg-micro">Watching / tracked</span><strong>{kpis.watching == null && kpis.tracked == null ? "—" : `${kpiText(kpis.watching)} / ${kpiText(kpis.tracked)}`}</strong></div>
            <div className="cg-kpi gx-glass"><span className="cg-micro">Latest Danny report</span><strong>{kpis.latestAt ? publishedLabel(kpis.latestAt) : "Not published"}</strong></div>
          </section>
          <section className="cg-card gx-glass" aria-label="Report selector">
            <p className="cg-micro">Danny's Claimers Reports</p>
            {reports && reports.length > 0 ? (
              <GlassList label="Report date" value={reportId} options={reportOptions.filter((option) => option.value)} onChange={setReportId} />
            ) : (
              <p className="cg-copy">Danny's first Claimers Report hasn't been published yet. The date list stays empty until Stayblz publishes one. No sample report is filled in.</p>
            )}
            {selectedReport ? <p className="cg-meta">{coverageLine(selectedReport) || "Scan coverage wasn't included with this report."}</p> : null}
          </section>
          <p className="cg-callout gx-glass">
            Track a scouted horse and it goes straight to <Link className="cg-text-link" to="/my-racing?tab=virtual">Virtual Stayblz</Link> for race-day and re-entry alerts.
          </p>
          <section className="cg-filter gx-glass" aria-label="Scouting filters">
            <div>
              <p className="cg-micro">Status</p>
              <div className="cg-scroller" role="group" aria-label="Status">
                {STATUS_FILTERS.map((status) => (
                  <button key={status.id} type="button" className="cg-pill-btn" aria-pressed={filters.status === status.id} onClick={() => setFilters((prev) => ({ ...prev, status: status.id }))}>
                    {status.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="cg-micro">Claiming price tier</p>
              <div className="cg-scroller" role="group" aria-label="Price tier">
                {PRICE_TIERS.map((tier) => (
                  <button key={tier.id} type="button" className="cg-pill-btn" aria-pressed={filters.tier === tier.id} onClick={() => setFilters((prev) => ({ ...prev, tier: tier.id }))}>
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="cg-micro">Sex</p>
              <div className="cg-scroller" role="group" aria-label="Sex">
                {SEX_FILTERS.map((sex) => (
                  <button key={sex.id} type="button" className="cg-pill-btn" aria-pressed={filters.sex === sex.id} onClick={() => setFilters((prev) => ({ ...prev, sex: sex.id }))}>
                    {sex.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="cg-scroller" role="group" aria-label="Optional claiming">
              <button type="button" className="cg-pill-btn" aria-pressed={filters.optionalOnly} onClick={() => setFilters((prev) => ({ ...prev, optionalOnly: !prev.optionalOnly }))}>
                Optional claiming
              </button>
            </div>
            <div>
              <p className="cg-micro">Value signals</p>
              <div className="cg-scroller" role="group" aria-label="Value signals">
                {VALUE_SIGNALS.map((signal) => (
                  <button
                    key={signal.id}
                    type="button"
                    className="cg-pill-btn"
                    aria-pressed={filters.valueSignals.includes(signal.id)}
                    onClick={() => setFilters((prev) => ({ ...prev, valueSignals: toggleSignal(prev.valueSignals, signal.id) }))}
                  >
                    {signal.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="cg-micro">Breeding future</p>
              <div className="cg-scroller" role="group" aria-label="Breeding future">
                {BREEDING_FILTERS.map((item) => (
                  <button key={item.id} type="button" className="cg-pill-btn" aria-pressed={filters.breeding === item.id} onClick={() => setFilters((prev) => ({ ...prev, breeding: item.id }))}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="cg-micro">Date</p>
              <div className="cg-scroller" role="group" aria-label="Race date">
                <button type="button" className="cg-pill-btn" aria-pressed={filters.date === ""} onClick={() => setFilters((prev) => ({ ...prev, date: "" }))}>
                  All dates
                </button>
                {dates.map((day) => (
                  <button key={day} type="button" className="cg-pill-btn" aria-pressed={filters.date === day} onClick={() => setFilters((prev) => ({ ...prev, date: prev.date === day ? "" : day }))}>
                    {dateChipLabel(day)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="cg-micro">Risk flags</p>
              <div className="cg-scroller" role="group" aria-label="Risk flags">
                {RISK_FILTERS.map((risk) => (
                  <button
                    key={risk.id}
                    type="button"
                    className="cg-pill-btn"
                    aria-pressed={filters.risks.includes(risk.id)}
                    onClick={() => setFilters((prev) => ({ ...prev, risks: toggleRisk(prev.risks, risk.id) }))}
                  >
                    {risk.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="cg-fields">
              <label className="cg-field">
                <span className="cg-micro">Search horse, sire, dam, or track</span>
                <input value={search} placeholder="Search the report" autoComplete="off" maxLength={80} onChange={(event) => setSearch(event.target.value)} />
              </label>
              <label className="cg-field">
                <span className="cg-micro">Target stallion</span>
                <input value={stallion} placeholder="Panther Island" autoComplete="off" maxLength={80} onChange={(event) => setStallion(event.target.value)} />
              </label>
              <GlassList label="Track" value={filters.track} options={trackOptions} onChange={(track) => setFilters((prev) => ({ ...prev, track }))} />
              <GlassList label="Sort" value={filters.sort} options={SORTS.map((item) => ({ value: item.id, label: item.label }))} onChange={(sort) => {
                const next = SORTS.find((item) => item.id === sort);
                if (next) setFilters((prev) => ({ ...prev, sort: next.id }));
              }} />
            </div>
            <div className="cg-switches">
              <button type="button" className="cg-switch" role="switch" aria-checked={filters.notifyOnNewMatches} onClick={() => setFilters((prev) => ({ ...prev, notifyOnNewMatches: !prev.notifyOnNewMatches }))}>
                <span>Notify on new matches</span>
                <span className="cg-knob" aria-hidden="true"><i /></span>
              </button>
              <button type="button" className="cg-switch" role="switch" aria-checked={filters.postTimeReminder} onClick={() => setFilters((prev) => ({ ...prev, postTimeReminder: !prev.postTimeReminder }))}>
                <span>Post-time reminder</span>
                <span className="cg-knob" aria-hidden="true"><i /></span>
              </button>
            </div>
            <p className="cg-status">Alert hooks are saved with your scouting profile.</p>
            <button type="button" className="cg-go" disabled={saving} onClick={() => void saveProfile()}>{saving ? "Saving…" : "Save scouting profile"}</button>
            {notice ? <p className="cg-ok" role="status">{notice}</p> : null}
            {saveError ? <p className="cg-alert" role="alert">{saveError}</p> : null}
          </section>
          {loading && !board ? <p className="cg-status" role="status">Loading claiming entries…</p> : null}
          {boardError ? (
            <div className="cg-empty gx-glass" role="alert">
              <h2>The board didn't load</h2>
              <p className="cg-copy">{boardError}</p>
            </div>
          ) : null}
          {missingBoard ? (
            <div className="cg-empty gx-glass">
              <h2>{reports && reports.length === 0 ? "Waiting on Danny's first report" : "Claiming board not published yet"}</h2>
              <p className="cg-copy">{reports && reports.length === 0 ? "Danny's first Claimers Report hasn't been published yet. Scouted horses will be listed here when it is. Nothing on this page is a sample horse." : "The claiming board isn't on this server yet. Entries will group by price tier once Stayblz publishes them. No sample horses are shown."}</p>
            </div>
          ) : null}
          {noRows ? (
            <div className="cg-empty gx-glass">
              <h2>{empty.title}</h2>
              <p className="cg-copy">{empty.body}</p>
            </div>
          ) : null}
          {visible.length > 0 ? <p className="cg-meta cg-tally">{visible.length === 1 ? "1 claiming entry" : `${visible.length.toLocaleString("en-US")} claiming entries`}</p> : null}
          {standouts.length > 0 ? (
            <section className="cg-tier gx-glass" aria-labelledby="cg-standouts-title">
              <div className="cg-tier-head">
                <h2 id="cg-standouts-title">Standouts</h2>
                <span className="cg-count">{standouts.length}</span>
              </div>
              <p className="cg-meta">Marked standouts on this report, ahead of the full list.</p>
              {groupByDisplayTier(standouts).map((tier) => (
                <div key={`standout-${tier.id}`}>
                  <h3 className="cg-subhead">{tier.label}</h3>
                  {renderRows(tier.entries, `standout-${tier.id}`)}
                </div>
              ))}
            </section>
          ) : null}
          {groupByDisplayTier(visible).map((tier) => {
            const ordered = sortClaimEntries(tier.entries, viewFilters.sort);
            const split = splitBreeding(ordered);
            const geldOpen = viewFilters.breeding === "gelding" || openGeldings[tier.id] === true;
            return (
              <section className="cg-tier gx-glass" key={tier.id}>
                <div className="cg-tier-head">
                  <h2>{tier.label}</h2>
                  <span className="cg-count">{ordered.length}</span>
                </div>
                {split.prospects.length > 0 ? renderRows(split.prospects, tier.id) : null}
                {split.geldings.length > 0 ? (
                  <div className="cg-geld">
                    <button
                      type="button"
                      className="cg-geld-btn"
                      aria-expanded={geldOpen}
                      onClick={() => setOpenGeldings((prev) => ({ ...prev, [tier.id]: !geldOpen }))}
                    >
                      <span>Geldings — no breeding future</span>
                      <span className="cg-count">{split.geldings.length}</span>
                    </button>
                    {geldOpen ? renderRows(split.geldings, `${tier.id}-gelding`) : null}
                  </div>
                ) : null}
              </section>
            );
          })}
        </>
      )}
    </>
  );
}
