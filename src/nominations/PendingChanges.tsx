import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useConfirm } from "../components/ui/Confirm";
import { ApiError, nominationsApi, type PaymentStatus, type PendingChange } from "./api";
import { calendarDay, dayLabel, nominationLabel, paidLabel } from "./format";

/** Fired after a save that waits for another owner, so the list on that horse reloads. */
export const CHANGES_EVENT = "nominations:changes";

export function announceChange(horseId: string) {
  window.dispatchEvent(new CustomEvent(CHANGES_EVENT, { detail: horseId }));
}

/** What the change does, e.g. "mark Nominated" or "mark Paid (Sustaining, Mar 1, 2027)". The race is linked beside it. */
function describe(change: PendingChange): string {
  if (change.kind === "payment") {
    const what = change.status ? paidLabel(change.status as PaymentStatus) : "a payment change";
    const deadline = change.deadlineLabel ? ` (${change.deadlineLabel}${change.dueOn ? `, ${dayLabel(change.dueOn)}` : ""})` : "";
    return `mark ${what}${deadline}`;
  }
  return `mark ${change.status ? nominationLabel(change.status) : "a nomination change"}`;
}

/** "Asked Dec 20, 2026", or nothing when the server sent no date. */
function askedOn(change: PendingChange): string {
  const day = calendarDay(change.createdAt);
  return day ? `Asked ${dayLabel(day, "")}` : "";
}

/**
 * Co-owner changes waiting for approval on one horse (require_approval on).
 * Owners see them: another owner accepts or declines, the proposer can withdraw.
 * Hidden for anyone the server refuses (trainers 403, others 404) and when nothing is waiting.
 */
export default function PendingChanges({ horseId, onAnswered }: { horseId: string; onAnswered?: () => void }) {
  const confirm = useConfirm();
  const [changes, setChanges] = useState<PendingChange[] | null>(null);
  /** The change being answered and how, so only the button that was pressed says Saving. */
  const [busy, setBusy] = useState<{ id: string; accept: boolean } | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    nominationsApi
      .horseChanges(horseId)
      .then((rows) => {
        if (live) setChanges(rows);
      })
      .catch(() => {
        if (live) setChanges([]);
      });
    return () => {
      live = false;
    };
  }, [horseId, attempt]);

  useEffect(() => {
    function reload(event: Event) {
      if ((event as CustomEvent<string>).detail !== horseId) return;
      setNote("");
      setError("");
      setAttempt((n) => n + 1);
    }
    window.addEventListener(CHANGES_EVENT, reload);
    return () => window.removeEventListener(CHANGES_EVENT, reload);
  }, [horseId]);

  async function answer(change: PendingChange, accept: boolean) {
    if (busy) return;
    if (!accept) {
      const sure = await confirm({
        title: change.mine ? "Withdraw your change?" : "Decline this change?",
        message: change.mine
          ? "It won't be saved. You can make the change again later."
          : `${change.proposedBy}'s change won't be saved. They can ask again.`,
        confirmLabel: change.mine ? "Withdraw" : "Decline",
        tone: "danger",
      });
      if (!sure) return;
    }
    setBusy({ id: change.id, accept });
    setError("");
    setNote("");
    try {
      await nominationsApi.answerChange(horseId, change.id, accept);
      setChanges((current) => (current ?? []).filter((item) => item.id !== change.id));
      setNote(accept ? "Change accepted and saved." : change.mine ? "Your change was withdrawn." : "Change declined. Nothing was saved.");
      if (accept) onAnswered?.();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That answer couldn't be saved.");
      if (reason instanceof ApiError && reason.status === 409) setAttempt((n) => n + 1);
    } finally {
      setBusy(null);
    }
  }

  if (!changes || (!changes.length && !note && !error)) return null;
  const waitingOnMe = changes.filter((change) => change.canAccept).length;

  return (
    <div className="nom-pending gx-glass" role="region" aria-labelledby={`nom-pending-${horseId}`}>
      <div className="nom-pending-head">
        <h3 id={`nom-pending-${horseId}`}>Waiting for approval</h3>
        {changes.length > 0 && <span className="nom-pill is-warn">{changes.length}</span>}
      </div>
      {changes.length > 0 && (
        <p className="nom-meta">
          {waitingOnMe
            ? `${waitingOnMe === 1 ? "1 change needs" : `${waitingOnMe} changes need`} your OK. Nothing is saved until an owner accepts.`
            : "This horse needs another owner's OK before a co-owner's change is saved."}
        </p>
      )}
      <ul className="nom-pending-list">
        {changes.map((change) => {
          const mineBusy = busy?.id === change.id;
          return (
            <li key={change.id} className="nom-pending-row">
              <p>
                <strong>{change.mine ? "You" : change.proposedBy}</strong> {change.mine ? "asked to" : "wants to"} {describe(change)} for{" "}
                {change.raceId ? (
                  <Link className="nom-link" to={`/nominations/races/${change.raceId}`}>
                    {change.raceName}
                  </Link>
                ) : (
                  change.raceName
                )}.
              </p>
              {askedOn(change) ? <p className="nom-meta">{askedOn(change)}</p> : null}
              <div className="nom-pending-actions">
                {change.canAccept && (
                  <button type="button" className="nom-btn" disabled={busy !== null} onClick={() => void answer(change, true)}>
                    {mineBusy && busy?.accept ? "Saving…" : "Accept"}
                  </button>
                )}
                <button type="button" className="nom-btn nom-btn-quiet" disabled={busy !== null} onClick={() => void answer(change, false)}>
                  {mineBusy && !busy?.accept ? "Saving…" : change.mine ? "Withdraw" : "Decline"}
                </button>
                {change.mine && <span className="nom-meta">Waiting for another owner to accept.</span>}
              </div>
            </li>
          );
        })}
      </ul>
      {note && (
        <p className="nom-state" role="status">
          {note}
        </p>
      )}
      {error && (
        <p className="nom-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
