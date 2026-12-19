import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ClaimAiButton from "./ClaimAiButton";
import {
  STATUS_ACTIONS,
  STATUS_FILTERS,
  ageLabel,
  briefVisible,
  claimTag,
  isDanny,
  boardPedigree,
  profileHref,
  publishedLabel,
  riskChips,
  scheduleLine,
  sexLine,
  uncheckedLabel,
  valueChips,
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

function scoutNoteParts(entry: ClaimEntry, brief: ScoutBrief | null): { label: string; text: string }[] {
  const summary = brief?.summaryNotes || entry.whyValue;
  const blackType = brief?.blackTypeNotes || [entry.ownBlackTypeText, entry.damBlackTypeText].filter(Boolean).join("\n");
  const risks = brief?.riskNotes || riskChips(entry).map((chip) => chip.label).join("\n");
  const parts = [
    { label: brief && isDanny(brief) ? "Black type · sire book · risk" : "Scout brief", text: summary },
    { label: "Black type", text: blackType && blackType !== summary ? blackType : "" },
    { label: "Sire book", text: brief?.sireBookNotes && brief.sireBookNotes !== summary ? brief.sireBookNotes : "" },
    { label: "Risk", text: risks && risks !== summary ? risks : "" },
    { label: "Cross check", text: brief?.crossNotes ?? "" },
    { label: "Re-entered", text: brief?.reEnteredNote ?? "" },
  ];
  return parts.filter((part) => part.text);
}

function BriefNotes({ entry, brief }: { entry: ClaimEntry; brief: ScoutBrief | null }) {
  const parts = scoutNoteParts(entry, brief);
  const danny = Boolean(brief && isDanny(brief));
  return (
    <>
      {parts.map((part) => (
        <p className="cg-note" key={part.label}><span className="cg-micro">{part.label}</span>{part.text}</p>
      ))}
      {danny && parts.length === 0 ? (
        <p className="cg-meta">Danny published this mark. Notes are not attached yet.</p>
      ) : null}
      {brief?.equibaseUrl ? (
        <a className="cg-quiet" href={brief.equibaseUrl} target="_blank" rel="noopener noreferrer">Equibase profile</a>
      ) : null}
    </>
  );
}

export default function ScoutCard({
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
  const scoutNotes = scoutNoteParts(entry, brief);
  const visibleBrief = briefVisible(brief) || scoutNotes.length > 0 ? brief : null;
  const salesChecked = open ? draft.salesChecked : watch ? watch.salesChecked : entry.salesChecked;
  const vetChecked = open ? draft.vetChecked : watch ? watch.vetChecked : entry.vetChecked;
  const unchecked = uncheckedLabel(salesChecked, vetChecked);
  const tag = claimTag(entry);
  const pedigree = boardPedigree(entry);
  const gelding = entry.breeding === "gelding";
  const when = scheduleLine(entry);
  const identity = [sexLine(entry), ageLabel(entry)].filter(Boolean).join(" · ");
  const href = profileHref(entry);
  const evidence = valueChips(entry);
  const risks = riskChips(entry);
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
      <div className="cg-scout-main">
        <div className="cg-card-top">
          {href ? (
            <Link className="cg-name cg-name-link" to={href}>{entry.horseName}{pedigree ? <span className="cg-name-ped"> ({pedigree})</span> : null}</Link>
          ) : (
            <h3 className="cg-name">{entry.horseName}{pedigree ? <span className="cg-name-ped"> ({pedigree})</span> : null}</h3>
          )}
          <div className="cg-card-tools">
            {tag ? <span className="cg-chip cg-tag">{tag}</span> : null}
            <ClaimAiButton entry={entry} />
          </div>
        </div>
        {identity ? gelding ? <p className="cg-gelding">{identity}</p> : <p className="cg-idline"><span className="cg-micro">{identity}</span></p> : null}
        {when ? <p className="cg-meta">{when}</p> : null}
        {entry.trainer ? <p className="cg-meta">{entry.trainer}</p> : null}
        {evidence.length ? (
          <div className="cg-pills">
            {evidence.map((chip) => (
              <span className="cg-chip" key={chip.label} title={chip.detail || undefined}>{chip.label}</span>
            ))}
          </div>
        ) : null}
        {evidence.some((chip) => chip.detail) ? (
          <div className="cg-evidence">
            {evidence.filter((chip) => chip.detail).map((chip) => (
              <p className="cg-evidence-line" key={`${chip.label}-detail`}>
                <span className="cg-micro">{chip.detailLabel}</span>
                <span className="cg-clamp">{chip.detail}</span>
              </p>
            ))}
          </div>
        ) : null}
        {entry.whyValue ? <p className="cg-meta cg-clamp">{entry.whyValue}</p> : null}
        <div className="cg-pills">
          {visibleBrief?.scoutAgentName ? (
            <span className="cg-chip">
              {isDanny(visibleBrief) ? "Scouted by Danny" : `Scouted by ${visibleBrief.scoutAgentName}`}
              {published ? ` · ${published}` : ""}
            </span>
          ) : null}
          {entry.isOptionalClaiming ? <span className="cg-chip is-caution">{entry.optionalClaimNote}</span> : null}
          {reEntered ? <span className="cg-chip">Re-entered</span> : null}
          {risks.map((chip) => (
            <span className={`cg-chip${chip.tone === "caution" ? " is-caution" : " is-muted"}`} key={chip.label}>{chip.label}</span>
          ))}
          <span className="cg-chip is-muted">{STATUS_FILTERS.find((item) => item.id === entry.status)?.label ?? entry.status}</span>
          {watch ? <span className="cg-chip is-muted">{watch.postTimeAlert ? "Post-time alert on" : "Post-time alert off"}</span> : null}
          {unchecked ? <span className="cg-chip is-muted">{unchecked}</span> : null}
        </div>
        {visibleBrief || scoutNotes.length ? <BriefNotes entry={entry} brief={brief} /> : null}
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
            <span>Watchlist</span>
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
            {scoutNotes.length ? (
              <BriefNotes entry={entry} brief={brief} />
            ) : (
              <p className="cg-copy">No scout summary, black-type note, or risk note is published for this horse yet. Nothing is filled in for you.</p>
            )}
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
