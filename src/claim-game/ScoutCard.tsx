import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  STATUS_ACTIONS,
  STATUS_FILTERS,
  briefVisible,
  claimTag,
  isDanny,
  pedigreeLine,
  publishedLabel,
  scheduleLine,
  uncheckedLabel,
  type ClaimEntry,
  type PipelineStatus,
  type ScoutBrief,
  type WatchItem,
} from "./parse";

export type NoteDraft = {
  stallionCrossNote: string;
  salesChecked: boolean;
  vetChecked: boolean;
  notes: string;
};

function draftFrom(entry: ClaimEntry, watch: WatchItem | null): NoteDraft {
  return {
    stallionCrossNote: watch?.stallionCrossNote ?? "",
    salesChecked: watch ? watch.salesChecked : entry.salesChecked,
    vetChecked: watch ? watch.vetChecked : entry.vetChecked,
    notes: watch?.notes ?? "",
  };
}

function BriefNotes({ brief }: { brief: ScoutBrief }) {
  const danny = isDanny(brief);
  const summary = brief.summaryNotes;
  const extra = [
    ["Black type", brief.blackTypeNotes],
    ["Sire book", brief.sireBookNotes],
    ["Risk", brief.riskNotes],
  ].filter(([, text]) => text && text !== summary);
  return (
    <>
      {summary ? <p className="cg-note"><span className="cg-micro">{danny ? "Black type · sire book · risk" : "Scout brief"}</span>{summary}</p> : null}
      {extra.map(([label, text]) => <p className="cg-note" key={label}><span className="cg-micro">{label}</span>{text}</p>)}
      {brief.crossNotes ? <p className="cg-note"><span className="cg-micro">Cross check</span>{brief.crossNotes}</p> : null}
      {brief.reEnteredNote ? <p className="cg-note"><span className="cg-micro">Re-entered</span>{brief.reEnteredNote}</p> : null}
      {danny && !summary && !brief.crossNotes && !brief.reEnteredNote && extra.length === 0 ? (
        <p className="cg-meta">Danny published this mark. Notes are not attached yet.</p>
      ) : null}
      {brief.equibaseUrl ? (
        <a className="cg-quiet" href={brief.equibaseUrl} target="_blank" rel="noopener noreferrer">Equibase profile</a>
      ) : null}
    </>
  );
}

export default function ScoutCard({
  index,
  entry,
  watch,
  trackedId,
  alertsOn,
  busy,
  showSavedNotes,
  onWatch,
  onSaveNotes,
  onTrack,
  onStatus,
  onManagerNotes,
}: {
  index: number;
  entry: ClaimEntry;
  watch: WatchItem | null;
  trackedId: string;
  alertsOn: boolean;
  busy: boolean;
  showSavedNotes: boolean;
  onWatch: (on: boolean) => Promise<void>;
  onSaveNotes: (draft: NoteDraft) => Promise<void>;
  onTrack: () => Promise<void>;
  onStatus: (status: PipelineStatus) => Promise<void>;
  onManagerNotes: (notes: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [barnOpen, setBarnOpen] = useState(false);
  const [barnNotes, setBarnNotes] = useState(entry.managerNotes);
  const [draft, setDraft] = useState(() => draftFrom(entry, watch));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const brief = entry.scoutBrief;
  const visibleBrief = briefVisible(brief) ? brief : null;
  const salesChecked = open ? draft.salesChecked : watch ? watch.salesChecked : entry.salesChecked;
  const vetChecked = open ? draft.vetChecked : watch ? watch.vetChecked : entry.vetChecked;
  const unchecked = uncheckedLabel(salesChecked, vetChecked);
  const tag = claimTag(entry);
  const pedigree = pedigreeLine(entry);
  const when = scheduleLine(entry);
  const reEntered = entry.reEntered || Boolean(visibleBrief?.reEnteredNote);
  const published = publishedLabel(visibleBrief?.publishedAt ?? "");
  const virtualHref = trackedId ? `/my-racing?tab=virtual&horse=${encodeURIComponent(trackedId)}` : "/my-racing?tab=virtual";

  useEffect(() => {
    if (!dirty) setDraft(draftFrom(entry, watch));
  }, [dirty, entry, watch]);
  useEffect(() => {
    setBarnNotes(entry.managerNotes);
  }, [entry.managerNotes]);

  function edit(next: NoteDraft) {
    setDraft(next);
    setDirty(true);
  }

  async function save() {
    setError("");
    try {
      await onSaveNotes(draft);
      setDirty(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Those notes could not be saved.");
    }
  }

  async function toggleWatch() {
    setError("");
    try {
      await onWatch(!(watch?.postTimeAlert === true));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The watchlist could not be updated.");
    }
  }

  async function track() {
    setError("");
    try {
      await onTrack();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "This horse could not be added to Virtual Stayblz.");
    }
  }

  async function setStatus(status: PipelineStatus) {
    setError("");
    try {
      await onStatus(status);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That status could not be saved.");
    }
  }

  async function saveBarn() {
    setError("");
    try {
      await onManagerNotes(barnNotes);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Those barn notes could not be saved.");
    }
  }

  return (
    <article className="cg-scout">
      <span className="cg-num">{String(index).padStart(2, "0")}</span>
      <div className="cg-scout-main">
        <div className="cg-card-top">
          <h3 className="cg-name">{entry.horseName}</h3>
          {visibleBrief?.scoutAgentName ? (
            <span className="cg-chip">
              {isDanny(visibleBrief) ? "Scouted by Danny" : `Scouted by ${visibleBrief.scoutAgentName}`}
              {published ? ` · ${published}` : ""}
            </span>
          ) : null}
        </div>
        {pedigree ? <p className="cg-ped">{pedigree}</p> : null}
        <div className="cg-pills">
          {tag ? <span className="cg-chip">{tag}</span> : null}
          {entry.isOptionalClaiming ? <span className="cg-chip is-caution">{entry.optionalClaimNote}</span> : null}
          {reEntered ? <span className="cg-chip">Re-entered</span> : null}
          <span className="cg-chip is-muted">{STATUS_FILTERS.find((item) => item.id === entry.status)?.label ?? entry.status}</span>
          {watch ? <span className="cg-chip is-muted">{watch.postTimeAlert ? "Post-time alert on" : "Post-time alert off"}</span> : null}
          {unchecked ? <span className="cg-chip is-muted">{unchecked}</span> : null}
        </div>
        {when ? <p className="cg-meta">{when}</p> : null}
        {visibleBrief ? <BriefNotes brief={visibleBrief} /> : null}
        {entry.managerNotes ? <p className="cg-note"><span className="cg-micro">Barn / manager</span>{entry.managerNotes}</p> : null}
        {showSavedNotes && (watch?.stallionCrossNote || watch?.notes) ? (
          <div>
            {watch.stallionCrossNote ? <p className="cg-note"><span className="cg-micro">Your cross</span>{watch.stallionCrossNote}</p> : null}
            {watch.notes ? <p className="cg-note"><span className="cg-micro">Your notes</span>{watch.notes}</p> : null}
          </div>
        ) : null}
        <div className="cg-scroller" role="group" aria-label={`Status for ${entry.horseName}`}>
          {STATUS_ACTIONS.map((action) => (
            <button key={action.status} type="button" className="cg-pill-btn" aria-pressed={entry.status === action.status} disabled={busy} onClick={() => void setStatus(action.status)}>
              {action.label}
            </button>
          ))}
        </div>
        <div className="cg-actions">
          <button type="button" className="cg-switch" role="switch" aria-checked={watch?.postTimeAlert === true} disabled={busy} onClick={() => void toggleWatch()}>
            <span>Watch &amp; Alert</span>
            <span className="cg-knob" aria-hidden="true"><i /></span>
          </button>
          <button type="button" className="cg-quiet" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            Scout notes
          </button>
          <button type="button" className="cg-quiet" aria-expanded={barnOpen} onClick={() => setBarnOpen((value) => !value)}>
            Barn notes
          </button>
          {trackedId ? (
            <Link className="cg-track-on" to={virtualHref}>In Virtual Stayblz</Link>
          ) : (
            <button type="button" className="cg-track" disabled={busy} onClick={() => void track()}>
              {busy ? "Adding…" : "Track in Virtual Stayblz"}
            </button>
          )}
        </div>
        {trackedId && !alertsOn ? <p className="cg-status">Tracked in Virtual Stayblz. Race alerts could not be turned on.</p> : null}
        {barnOpen ? (
          <div className="cg-notes">
            <label className="cg-field">
              <span className="cg-micro">Barn / manager notes</span>
              <textarea value={barnNotes} maxLength={2000} onChange={(event) => setBarnNotes(event.target.value)} />
            </label>
            <button type="button" className="cg-quiet" disabled={busy} onClick={() => void saveBarn()}>Save barn notes</button>
          </div>
        ) : null}
        {open ? (
          <div className="cg-notes">
            <label className="cg-field">
              <span className="cg-micro">Stallion cross</span>
              <textarea value={draft.stallionCrossNote} maxLength={2000} onChange={(event) => edit({ ...draft, stallionCrossNote: event.target.value })} />
            </label>
            <button type="button" className="cg-switch" role="switch" aria-checked={draft.salesChecked} onClick={() => edit({ ...draft, salesChecked: !draft.salesChecked })}>
              <span>Sales checked</span>
              <span className="cg-knob" aria-hidden="true"><i /></span>
            </button>
            <button type="button" className="cg-switch" role="switch" aria-checked={draft.vetChecked} onClick={() => edit({ ...draft, vetChecked: !draft.vetChecked })}>
              <span>Vet checked</span>
              <span className="cg-knob" aria-hidden="true"><i /></span>
            </button>
            <label className="cg-field">
              <span className="cg-micro">Personal notes</span>
              <textarea value={draft.notes} maxLength={2000} onChange={(event) => edit({ ...draft, notes: event.target.value })} />
            </label>
            <button type="button" className="cg-quiet" disabled={busy} onClick={() => void save()}>Save notes</button>
            <p className="cg-status">Saving notes keeps this horse on your Claim Watchlist.</p>
          </div>
        ) : null}
        {error ? <p className="cg-alert" role="alert">{error}</p> : null}
      </div>
    </article>
  );
}
