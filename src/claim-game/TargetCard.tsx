import { Link } from "react-router-dom";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import TrackTrainers from "./TrackTrainers";
import { AuctionSales, UpcomingRace, ValueMeter, claimPill } from "./PickCard";
import { breedingUpsideBadge, identityMeta } from "./parse";
import {
  targetBlackTypeNotes,
  targetBlackTypeRows,
  targetClaimLabel,
  targetEquibaseUrl,
  targetHasBlackType,
  targetProfileHref,
  targetSnapshotRows,
  targetWhyPills,
  targetWhySummary,
} from "./targetCard";
import type { PipelineStatus, WatchItem } from "./parse";

const TARGET_STATUSES: { status: PipelineStatus; label: string }[] = [
  { status: "watching", label: "Watching" },
  { status: "shortlisted", label: "Targeting" },
  { status: "claimed", label: "Claimed" },
  { status: "dismissed", label: "Passed" },
];

function countdown(entry: WatchItem["entry"]): string {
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

function TargetBlackType({ entry }: { entry: WatchItem["entry"] }) {
  if (!targetHasBlackType(entry)) {
    return <p className="cg-bt-empty">No black type on file</p>;
  }
  const rows = targetBlackTypeRows(entry);
  const notes = targetBlackTypeNotes(entry);
  return (
    <div className="cg-bt-block cg-target-bt">
      {rows.length ? (
        <table className="cg-bt-table">
          <caption className="cg-micro">Black type</caption>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.label}</th>
                <td>Yes</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {notes.length ? (
        <div className="cg-bt-lines">
          {notes.map((note) => (
            <p key={note.id}><span className="cg-micro">{note.label}</span> {note.text}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function TargetCard({
  item,
  busy,
  notesOpen,
  notesDraft,
  onAlert,
  onStatus,
  onToggleNotes,
  onNotesDraft,
  onSaveNotes,
  onRemove,
}: {
  item: WatchItem;
  busy: boolean;
  notesOpen: boolean;
  notesDraft: string;
  onAlert: (on: boolean) => void;
  onStatus: (status: PipelineStatus) => void;
  onToggleNotes: () => void;
  onNotesDraft: (value: string) => void;
  onSaveNotes: () => void;
  onRemove: () => void;
}) {
  const entry = item.entry;
  const status = TARGET_STATUSES.some((row) => row.status === entry.status) ? entry.status : "watching";
  const href = targetProfileHref(entry);
  const equibase = targetEquibaseUrl(entry);
  const claim = targetClaimLabel(entry);
  const snapshot = targetSnapshotRows(entry);
  const pills = targetWhyPills(entry);
  const summary = targetWhySummary(entry);

  return (
    <li className="cg-target gx-glass">
      <div className="cg-target-top">
        {href ? (
          <Link className="cg-pick-name" to={href}>{item.horseName}</Link>
        ) : (
          <strong className="cg-target-name">{item.horseName}</strong>
        )}
        {identityMeta(entry) ? <p className="cg-pick-meta"><span className="cg-pick-sex">{identityMeta(entry)}</span>{breedingUpsideBadge(entry) ? <span className="cg-pick-age">{breedingUpsideBadge(entry)}</span> : null}</p> : null}
        <HorsePedigreeLine horse={entry} wrap />
        <span className="cg-status-pill">{TARGET_STATUSES.find((row) => row.status === status)?.label ?? "Watching"}</span>
      </div>
      {href || equibase ? (
        <div className="cg-target-links">
          {href ? <Link className="cg-quiet-link" to={href}>View Horse Profile</Link> : null}
          {equibase ? (
            <a className="cg-quiet-link cg-equibase-link" href={equibase} target="_blank" rel="noreferrer">Equibase</a>
          ) : null}
        </div>
      ) : null}
      {claim ? <span className="cg-claim-pill">{claim}</span> : null}
      <ValueMeter entry={entry} shownClaimLabel={claimPill(entry)} />
      <AuctionSales entry={entry} />
      {snapshot.length ? (
        <dl className="cg-target-snap">
          {snapshot.map((row) => (
            <div key={row.id} className="cg-target-snap-row">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {pills.length ? (
        <ul className="cg-why-pills" aria-label={`Why ${item.horseName} is a target`}>
          {pills.map((pill) => <li key={pill}>{pill}</li>)}
        </ul>
      ) : null}
      {summary ? <p className="cg-why-copy">{summary}</p> : null}
      {countdown(entry) ? <p className="cg-pick-strip">{countdown(entry)}</p> : null}
      <TargetBlackType entry={entry} />
      <UpcomingRace entry={entry} />
      {entry.isOptionalClaiming ? <p className="cg-chip is-caution">{entry.optionalClaimNote}</p> : null}
      {entry.track ? <TrackTrainers track={entry.track} /> : null}
      <button
        type="button"
        className={`cg-watch${item.postTimeAlert ? " is-on" : ""}`}
        aria-pressed={item.postTimeAlert}
        disabled={busy}
        onClick={() => onAlert(!item.postTimeAlert)}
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
            disabled={busy}
            onClick={() => onStatus(row.status)}
          >
            {row.label}
          </button>
        ))}
      </div>
      <div className="cg-pick-actions">
        <button type="button" className="cg-quiet-link" aria-expanded={notesOpen} onClick={onToggleNotes}>
          Barn and vet notes
        </button>
        <button type="button" className="cg-quiet-link" disabled={busy} onClick={onRemove}>
          Remove
        </button>
      </div>
      {notesOpen ? (
        <div className="cg-notes">
          <label>
            Notes
            <textarea
              value={notesDraft}
              onChange={(event) => onNotesDraft(event.target.value)}
            />
          </label>
          <button type="button" className="cg-watch" disabled={busy} onClick={onSaveNotes}>
            Save notes
          </button>
        </div>
      ) : null}
    </li>
  );
}
