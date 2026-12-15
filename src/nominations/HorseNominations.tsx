import { useEffect, useState } from "react";
import { ApiError, nominationsApi, type HorseNomination, type NominationStatus } from "./api";
import { isPaid, nominationLabel } from "./format";
import { YourCopies } from "./Documents";
import DeadlineReminders from "./DeadlineReminders";
import { DeadlineFacts, LoadState, PayActions } from "./ui";
import "./nominations.css";

function RaceSteps({
  horseId,
  horseName,
  nomination,
  canEdit,
  onStatus,
}: {
  horseId: string;
  horseName: string;
  nomination: HorseNomination;
  canEdit: boolean;
  onStatus: (status: NominationStatus) => void;
}) {
  const [step, setStep] = useState<1 | 2>(nomination.status === "nominated" || nomination.status === "withdrawn" ? 2 : 1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(status: NominationStatus) {
    if (!canEdit || busy) return;
    setBusy(true);
    setError("");
    try {
      await nominationsApi.setNomination(horseId, nomination.raceId, status);
      onStatus(status);
      setStep(2);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That change couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="nom-card gx-glass">
      <p className="nom-horse">{nomination.raceName}</p>
      <p className="nom-meta">{[nomination.trackName, nominationLabel(nomination.status)].filter(Boolean).join(" · ")}</p>
      {canEdit && (
        <ol className="nom-steps" aria-label={`Update ${nomination.raceName}`}>
          <li>
            <button type="button" className="nom-chip" aria-current={step === 1 ? "step" : undefined} onClick={() => setStep(1)}>
              1. Status
            </button>
          </li>
          <li>
            <button type="button" className="nom-chip" aria-current={step === 2 ? "step" : undefined} onClick={() => setStep(2)}>
              2. Payments
            </button>
          </li>
        </ol>
      )}
      {step === 1 && canEdit ? (
        <div className="nom-choice">
          <p>Is {horseName} nominated?</p>
          <button type="button" className="nom-btn" disabled={busy} onClick={() => void choose("nominated")}>
            Nominated
          </button>
          <button type="button" className="nom-btn nom-btn-quiet" disabled={busy} onClick={() => void choose("withdrawn")}>
            Withdrawn
          </button>
        </div>
      ) : (
        <ul className="nom-deadlines">
          {nomination.deadlines.map((deadline) => (
            <li key={deadline.id || deadline.label}>
              <DeadlineFacts {...deadline} />
              <PayActions
                horseId={horseId}
                deadlineId={deadline.id}
                payeeName={deadline.payeeName}
                paymentUrl={deadline.paymentUrl}
                howToPay={deadline.howToPay}
                status={deadline.paymentStatus}
                canMark={canEdit}
              />
              {deadline.id && !isPaid(deadline.paymentStatus) ? (
                <DeadlineReminders horseId={horseId} deadlineId={deadline.id} />
              ) : null}
            </li>
          ))}
          {!nomination.deadlines.length && <li>No payments are listed for this race yet.</li>}
        </ul>
      )}
      <YourCopies horseId={horseId} raceId={nomination.raceId} />
      {error && (
        <p className="nom-error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}

/** Nominations for one horse. Hidden when the viewer has no tie to that horse (404). */
export default function HorseNominations({ horseId, horseName }: { horseId: string; horseName: string }) {
  const [data, setData] = useState<{ canEdit: boolean; nominations: HorseNomination[] } | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    nominationsApi
      .horseNominations(horseId)
      .then(async (nominations) => {
        const schedule = await nominationsApi.horseSchedule(horseId).catch(() => []);
        if (!live) return;
        const withDeadlines = nominations.nominations.map((nomination) => {
          if (nomination.deadlines.length) return nomination;
          const extra = schedule.filter((item) => item.raceId === nomination.raceId);
          return {
            ...nomination,
            deadlines: extra.map((item) => ({
              id: item.deadlineId,
              label: item.label,
              eventKind: item.eventKind,
              dueOn: item.dueOn,
              dueNote: "",
              basis: "",
              graceDays: null,
              graceNote: "",
              latestPostmarkOn: null,
              amountCents: item.amountCents,
              amountNote: "",
              payeeName: item.payeeName,
              paymentUrl: item.paymentUrl,
              howToPay: item.howToPay,
              formUrl: "",
              sourceLabel: "",
              sourceUrl: "",
              lastVerifiedOn: null,
              sourceLine: "",
              paymentStatus: item.paymentStatus,
            })),
          };
        });
        setData({ canEdit: nominations.canEdit, nominations: withDeadlines });
      })
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof ApiError && reason.status === 404) setHidden(true);
        else setError(reason instanceof ApiError ? reason.message : "Nominations couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [horseId, attempt]);

  if (hidden) return null;

  return (
    <section className="nom nom-section cm-card gx-glass" id="nominations" aria-labelledby="nom-horse-title">
      <h2 id="nom-horse-title">Nominations</h2>
      <LoadState loading={!data && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {data && !data.nominations.length && (
        <p className="nom-lead">
          {horseName} isn't pointed at a race yet. Suggested races are just below, and one tap points them.
        </p>
      )}
      {data?.nominations.map((nomination) => (
        <RaceSteps
          key={nomination.raceId}
          horseId={horseId}
          horseName={horseName}
          nomination={nomination}
          canEdit={data.canEdit}
          onStatus={(status) =>
            setData((current) =>
              current
                ? {
                    ...current,
                    nominations: current.nominations.map((item) => (item.raceId === nomination.raceId ? { ...item, status } : item)),
                  }
                : current,
            )
          }
        />
      ))}
      {data && !data.canEdit && data.nominations.length > 0 && (
        <p className="nom-lead">Only an owner, or a trainer who can edit records, can change these.</p>
      )}
    </section>
  );
}
