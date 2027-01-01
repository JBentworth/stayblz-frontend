import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { ApiError, nominationsApi, type HorseNomination, type NominationStatus, type ScheduleItem } from "./api";
import { isPaid, nominationLabel, todayIso } from "./format";
import StakeWindowToggle from "./StakeWindowToggle";
import { readStakeWindow, stakeWindow, type StakeWindow } from "./stakeWindow";
import { YourCopies } from "./Documents";
import DeadlineReminders from "./DeadlineReminders";
import RaceYear from "./RaceYear";
import { assembleRaceYear, isPointed, sortNominations, type RaceYearRow } from "./raceYearUtils";
import { mergeHorseNominations } from "./nominationsFromSchedule";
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
              {deadline.dueOn && deadline.dueOn < todayIso() ? null : (
              <PayActions
                raceId={nomination.raceId}
                horseId={horseId}
                deadlineId={deadline.id}
                payeeName={deadline.payeeName}
                paymentUrl={deadline.paymentUrl}
                howToPay={deadline.howToPay}
                status={deadline.paymentStatus}
                canMark={canEdit}
              />
              )}
              {deadline.id && !isPaid(deadline.paymentStatus) ? (
                <DeadlineReminders horseId={horseId} deadlineId={deadline.id} />
              ) : null}
            </li>
          ))}
          {!nomination.deadlines.length && <li>No payments are listed for this race yet.</li>}
        </ul>
      )}
      <YourCopies horseId={horseId} raceId={nomination.raceId} horseName={horseName} />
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
  const splitOn = useFeatures().stakesUpcomingPast;
  const [params, setParams] = useSearchParams();
  const windowView: StakeWindow = splitOn ? readStakeWindow(params.get("when")) : "upcoming";
  const [data, setData] = useState<{ canEdit: boolean; nominations: HorseNomination[]; schedule: ScheduleItem[] } | null>(null);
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
        const merged = mergeHorseNominations(horseId, nominations.nominations, schedule);
        const withDeadlines = merged.map((nomination) => {
          if (nomination.deadlines.length) return nomination;
          const extra = schedule.filter((item) => item.raceId === nomination.raceId && item.eventKind === "deadline");
          return {
            ...nomination,
            deadlines: extra.map((item) => ({
              id: item.deadlineId,
              label: item.label,
              eventKind: item.eventKind,
              paymentKind: "",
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
        setData({ canEdit: nominations.canEdit, nominations: withDeadlines, schedule });
      })
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof ApiError && reason.status === 404) {
          setHidden(false);
          setData({ canEdit: false, nominations: [], schedule: [] });
          setError("");
        } else setError(reason instanceof ApiError ? reason.message : "Nominations couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [horseId, attempt]);

  if (hidden) return null;

  const pointed = data?.nominations.filter((item) => isPointed(item.status)) ?? [];
  const rows: RaceYearRow[] = data ? assembleRaceYear(data.schedule, data.nominations) : [];
  const cards = (data ? sortNominations(pointed, todayIso()) : []).filter((nomination) => {
    if (!splitOn) return true;
    const schedule = (data?.schedule ?? []).filter((item) => item.raceId === nomination.raceId);
    const closed = schedule.find((item) => item.closedLabel)?.closedLabel ?? "";
    return (
      stakeWindow({
        closedLabel: closed,
        deadlines: nomination.deadlines.map((deadline) => ({
          dueOn: deadline.dueOn,
          label: deadline.label,
          paymentKind: deadline.paymentKind,
          amountCents: deadline.amountCents,
        })),
      }) === windowView
    );
  });

  function markPaid(deadlineId: string) {
    setData((current) =>
      current
        ? {
            ...current,
            schedule: current.schedule.map((item) => (item.deadlineId === deadlineId ? { ...item, paymentStatus: "paid" } : item)),
            nominations: current.nominations.map((nomination) => ({
              ...nomination,
              deadlines: nomination.deadlines.map((deadline) => (deadline.id === deadlineId ? { ...deadline, paymentStatus: "paid" } : deadline)),
            })),
          }
        : current,
    );
  }

  return (
    <section className="nom nom-section cm-card gx-glass" id="nominations" aria-labelledby="nom-horse-title">
      <h2 id="nom-horse-title">Nominations</h2>
      {splitOn ? (
        <StakeWindowToggle
          value={windowView}
          onChange={(next) =>
            setParams((current) => {
              const value = new URLSearchParams(current);
              if (next === "past") value.set("when", "past");
              else value.delete("when");
              return value;
            }, { replace: true })
          }
        />
      ) : null}
      <LoadState loading={!data && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {data && pointed.length > 0 && <RaceYear horseId={horseId} rows={rows} canEdit={data.canEdit} onPaid={markPaid} />}
      {data && !pointed.length && (
        <div className="nom-year-empty">
          <p className="nom-lead">Not nominated to any races yet.</p>
          <p className="nom-meta">Suggested races are listed below.</p>
          <Link className="nom-btn" to="/nominations">
            Find races
          </Link>
        </div>
      )}
      {cards.map((nomination) => (
        <RaceSteps
          key={nomination.raceId}
          horseId={horseId}
          horseName={horseName}
          nomination={nomination}
          canEdit={!!data?.canEdit}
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
