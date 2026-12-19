import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { fmtDayOrDate } from "../appTime";
import { claimApi, isMissingRoute, paymentRequired } from "./api";
import PickCard from "./PickCard";
import {
  publishedLabel,
  statusTarget,
  watchCreateBody,
  watchFor,
  type ClaimEntry,
  type PipelineStatus,
  type WatchItem,
} from "./parse";
import { weekLabel, type WeeklyPicks } from "./picks";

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

export default function Board({ onPayment }: { onPayment: (href: string) => void }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "targets" || params.get("tab") === "watchlist" ? "targets" : "picks";
  const [picks, setPicks] = useState<WeeklyPicks | null>(null);
  const [watch, setWatch] = useState<WatchItem[] | null>(null);
  const [watchMissing, setWatchMissing] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [openNotes, setOpenNotes] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  async function reloadWatch() {
    try {
      const list = await claimApi.watchlist();
      if (list) {
        setWatch(list);
        setWatchMissing(false);
      } else setWatchMissing(true);
    } catch (reason) {
      if (isMissingRoute(reason)) setWatchMissing(true);
    }
  }

  useEffect(() => {
    let gone = false;
    setLoading(true);
    claimApi
      .picks(20)
      .then((next) => {
        if (!gone) setPicks(next);
      })
      .catch((reason: unknown) => {
        const href = paymentRequired(reason);
        if (href) {
          onPayment(href);
          return;
        }
        if (!gone) setError(reason instanceof Error ? reason.message : "This week's picks could not be loaded.");
      })
      .finally(() => {
        if (!gone) setLoading(false);
      });
    void reloadWatch();
    return () => {
      gone = true;
    };
  }, [onPayment]);

  function setTab(next: "picks" | "targets") {
    const copy = new URLSearchParams(params);
    if (next === "targets") copy.set("tab", "targets");
    else copy.delete("tab");
    setParams(copy, { replace: true });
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
      await saveWatch(entry, { postTimeAlert: on, alertDayOf: on, alertMinutesBefore: 10 });
    } finally {
      setBusy("");
    }
  }

  async function onStatus(entry: ClaimEntry, status: PipelineStatus) {
    setBusy(entry.id);
    try {
      await claimApi.patchBrief(statusTarget(entry), { status });
      setWatch((current) =>
        (current ?? []).map((item) =>
          item.entryId === entry.id || item.entry.id === entry.id
            ? { ...item, entry: { ...item.entry, status } }
            : item,
        ),
      );
    } finally {
      setBusy("");
    }
  }

  async function saveNotes(item: WatchItem) {
    setBusy(item.id);
    try {
      await claimApi.patchWatch(item.id, { notes: drafts[item.id] ?? item.notes });
      await reloadWatch();
    } finally {
      setBusy("");
    }
  }

  const rows = picks?.picks ?? [];
  const updated = picks?.updatedAt ? publishedLabel(picks.updatedAt) : "";
  const range = weekLabel(picks);

  return (
    <div className="cg-picks">
      <header className="cg-picks-head">
        <p className="cg-micro">Claim Game</p>
        <h2>Top 20 Value Picks of the Week</h2>
        <p className="cg-picks-week">
          {range ? <span>{range}</span> : null}
          {updated ? <span className="cg-updated">Updated {updated}</span> : null}
        </p>
      </header>
      <div className="cg-tabs" role="tablist" aria-label="Claim Game">
        <button type="button" className="cg-tab" role="tab" aria-selected={tab === "picks"} onClick={() => setTab("picks")}>
          Top 20 Picks
        </button>
        <button type="button" className="cg-tab" role="tab" aria-selected={tab === "targets"} onClick={() => setTab("targets")}>
          My Targets
          {watch && watch.length > 0 ? <span className="cg-tab-count">{watch.length}</span> : null}
        </button>
      </div>
      {tab === "targets" ? (
        <section className="cg-targets" aria-labelledby="cg-targets-title">
          <h3 id="cg-targets-title">My Targets</h3>
          {watchMissing ? (
            <p className="cg-copy">Your targets aren't on this server yet. Nothing is added for you.</p>
          ) : watch && watch.length === 0 ? (
            <p className="cg-copy">No targets yet. Watch &amp; Alert on a pick saves that horse here.</p>
          ) : (
            <ol className="cg-target-list">
              {(watch ?? []).map((item) => {
                const entry = item.entry;
                const status = TARGET_STATUSES.some((row) => row.status === entry.status) ? entry.status : "watching";
                const notesOpen = openNotes === item.id;
                return (
                  <li key={item.id} className="cg-target gx-glass">
                    <div className="cg-target-top">
                      <strong>{item.horseName}</strong>
                      <span className="cg-status-pill">{TARGET_STATUSES.find((row) => row.status === status)?.label ?? "Watching"}</span>
                    </div>
                    <p className="cg-pick-strip">
                      {[
                        countdown(entry),
                        entry.track,
                        entry.raceNumber ? `Race ${entry.raceNumber}` : "",
                        entry.raceDate ? fmtDayOrDate(entry.raceDate) : "",
                        entry.postTimeLocal || entry.postTime,
                      ].filter(Boolean).join(" · ")}
                    </p>
                    <button
                      type="button"
                      className={`cg-watch${item.postTimeAlert ? " is-on" : ""}`}
                      aria-pressed={item.postTimeAlert}
                      disabled={busy === item.id}
                      onClick={() => void onWatch(entry, !item.postTimeAlert)}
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
                          onClick={() => void onStatus(entry, row.status)}
                        >
                          {row.label}
                        </button>
                      ))}
                    </div>
                    <button type="button" className="cg-quiet-link" aria-expanded={notesOpen} onClick={() => setOpenNotes(notesOpen ? "" : item.id)}>
                      Barn and vet notes
                    </button>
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
          )}
        </section>
      ) : loading ? (
        <p className="cg-status" role="status">Loading this week's picks…</p>
      ) : error ? (
        <p className="cg-copy" role="alert">{error}</p>
      ) : rows.length === 0 ? (
        <section className="cg-empty gx-glass">
          <h3>No picks published yet</h3>
          <p className="cg-copy">{picks?.emptyReason || "This week's value picks will appear here once they are published."}</p>
        </section>
      ) : (
        <ol className="cg-pick-list">
          {rows.map((entry, index) => (
            <li key={entry.id}>
              <PickCard
                entry={entry}
                rank={entry.standoutRank ?? index + 1}
                watch={watchFor(entry, watch ?? [])}
                busy={busy === entry.id}
                onWatch={(on) => void onWatch(entry, on)}
              />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
