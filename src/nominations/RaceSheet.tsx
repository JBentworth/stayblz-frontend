import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, nominationsApi, scheduleHorses, type RaceDetail, type ScheduleItem } from "./api";
import { isSettling, siteName, todayIso } from "./format";
import { RacePaperwork, YourCopies } from "./Documents";
import RaceTimeline from "./RaceTimeline";
import DeadlineReminders from "./DeadlineReminders";
import { MailOffer } from "./mail/MailSheet";
import { DeadlineFacts, LoadState, PayActions, SourceLine, VerifyNote } from "./ui";
import StakeDream, { dreamFromDetail, heroOverlay } from "./StakeDream";
import { TrackHero } from "./TrackVisual";
import "./nominations.css";

/** Paid or mailed for this horse on this deadline: copies stay, but no reminder and no offer to mail another form. */
function settledFor(item: ScheduleItem, horseId: string): boolean {
  const mark = item.eligibleHorses.find((row) => row.id === horseId);
  return mark ? mark.status === "paid" || mark.status === "mailed" : isSettling(item.paymentStatus);
}

export default function RaceSheet() {
  const { raceId = "" } = useParams();
  const [race, setRace] = useState<RaceDetail | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [report, setReport] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<ScheduleItem[]>([]);

  useEffect(() => {
    let live = true;
    setError("");
    setMissing(false);
    nominationsApi
      .race(raceId)
      .then((next) => {
        if (live) setRace(next);
      })
      .catch((reason) => {
        if (!live) return;
        if (reason instanceof ApiError && reason.status === 404) setMissing(true);
        else setError(reason instanceof ApiError ? reason.message : "This race couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [raceId, attempt]);

  useEffect(() => {
    if (race?.seedOnly === true) return;
    let live = true;
    Promise.all([nominationsApi.mySchedule("month"), nominationsApi.mySchedule("unpaid")])
      .then(([monthRows, unpaidRows]) => {
        if (!live) return;
        const seen = new Set<string>();
        setMine(
          [...monthRows, ...unpaidRows].filter((item) => {
            const key = `${item.horseId}-${item.deadlineId}`;
            if (item.raceId !== raceId || !item.deadlineId || seen.has(key)) return false;
            seen.add(key);
            return true;
          }),
        );
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [raceId, race?.seedOnly]);

  useEffect(() => {
    if (race?.seedOnly !== true) return;
    let live = true;
    nominationsApi
      .scheduleBrowse()
      .then((rows) => {
        if (!live) return;
        const seen = new Set<string>();
        setMine(
          rows.filter((item) => {
            const key = `${item.deadlineId}`;
            if (item.raceId !== raceId || !item.deadlineId || seen.has(key)) return false;
            seen.add(key);
            return true;
          }),
        );
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [raceId, race?.seedOnly]);

  async function sendReport() {
    const text = message.trim();
    if (!text || busy) return;
    setBusy(true);
    setSent("");
    try {
      await nominationsApi.suggestCorrection({ raceId, message: text });
      setMessage("");
      setReport(false);
      setSent("Sent to the nominations editors.");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That note couldn't be sent.");
    } finally {
      setBusy(false);
    }
  }

  if (missing)
    return (
      <div className="nom">
        <header className="nom-head">
          <h1>This race isn't published</h1>
          <p className="nom-lead">It may still be a draft, or the link is out of date.</p>
          <Link className="nom-btn nom-btn-quiet" to="/nominations/calendar">
            Back to the calendar
          </Link>
        </header>
      </div>
    );

  const formHost = race?.formUrl ? siteName(race.formUrl) : "";

  return (
    <div className="nom">
      <header className="nom-head">
        <Link className="nom-back" to="/nominations?tab=shop">
          Stakes
        </Link>
        {race ? (
          <TrackHero
            slug={race.trackSlug}
            name={race.trackName || race.name}
            state={race.state}
            raceName={race.name}
            seed={race.id}
            large
            overlay={heroOverlay(dreamFromDetail(race))}
          />
        ) : null}
        {race ? <StakeDream race={dreamFromDetail(race)} onHero /> : <h1>Race</h1>}
      </header>
      <LoadState loading={!race && !error && !missing} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {race && (
        <>
          <RaceTimeline raceId={raceId} deadlines={race.deadlines} />
          <VerifyNote />
          <SourceLine label={race.sourceLabel} url={race.sourceUrl} verifiedOn={race.lastVerifiedOn} line={race.sourceLine} />
          {formHost && race.payable !== false && !race.closedLabel ? (
            <a className="nom-link" href={race.formUrl} target="_blank" rel="noreferrer">
              Nomination form · {formHost}
            </a>
          ) : null}
          <RacePaperwork raceId={raceId} />
          {(() => {
            // Copies belong to the horse and race, so each horse gets them once, paid or mailed included.
            // Reminders are per deadline and only while something is still owed.
            // A seed-only race is filed on the official form outside the app, so its horses stay "eligible":
            // they still get reminders there, but never copies.
            const copied = new Set<string>();
            return mine.flatMap((item) =>
              scheduleHorses(item)
                .map((horse) => {
                  const mark = item.eligibleHorses.find((row) => row.id === horse.id);
                  const copies = mark
                    ? mark.status === "nominated" || mark.status === "paid" || mark.status === "mailed"
                    : Boolean(item.horseId) && item.paymentStatus !== "not_applicable";
                  const seedEligible = race.seedOnly === true && mark?.status === "eligible";
                  if (!copies && !seedEligible) return null;
                  const firstCopy = copies && !copied.has(horse.id);
                  if (copies) copied.add(horse.id);
                  const remind = !settledFor(item, horse.id);
                  if (!firstCopy && !remind) return null;
                  return (
                    <div key={`${horse.id}-${item.deadlineId}`}>
                      {firstCopy ? <YourCopies horseId={horse.id} raceId={raceId} horseName={horse.name} /> : null}
                      {remind ? <DeadlineReminders horseId={horse.id} deadlineId={item.deadlineId} /> : null}
                    </div>
                  );
                }),
            );
          })()}
          <ol className="nom-list">
            {race.deadlines.map((deadline, index) => (
              <li key={deadline.id || deadline.label} className="nom-card gx-glass">
                <DeadlineFacts
                  {...deadline}
                  formUrl={race.payable === false || race.closedLabel ? undefined : deadline.formUrl}
                />
                {race.seedOnly || race.payable === false || race.closedLabel || (deadline.dueOn != null && deadline.dueOn < todayIso()) ? null : (
                <div className="nom-pay-row">
                  <PayActions secondary raceId={raceId} deadlineId={deadline.id} payeeName={deadline.payeeName} paymentUrl={deadline.paymentUrl} howToPay={deadline.howToPay} status="unpaid" />
                  {index === 0 ? (
                    <MailOffer
                      raceId={raceId}
                      raceName={race.name}
                      horses={[
                        ...new Map(
                          mine.flatMap((item) =>
                            scheduleHorses(item)
                              .filter((horse) => !settledFor(item, horse.id))
                              .map((horse) => [horse.id, horse] as const),
                          ),
                        ).values(),
                      ]}
                    />
                  ) : null}
                </div>
                )}
                <SourceLine label={deadline.sourceLabel} url={deadline.sourceUrl} verifiedOn={deadline.lastVerifiedOn} line={deadline.sourceLine} />
              </li>
            ))}
          </ol>
          {!race.deadlines.length && (
            <p className="nom-lead">No published payments are listed for this race yet.</p>
          )}
          {sent && <p role="status">{sent}</p>}
          {report ? (
            <form
              className="nom-card gx-glass nom-report"
              onSubmit={(event) => {
                event.preventDefault();
                void sendReport();
              }}
            >
              <label className="nom-field">
                <span>What should change?</span>
                <textarea value={message} maxLength={500} rows={4} onChange={(event) => setMessage(event.target.value)} />
              </label>
              <div className="nom-row-actions">
                <button type="submit" className="nom-btn" disabled={busy || !message.trim()}>
                  {busy ? "Sending…" : "Send correction"}
                </button>
                <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setReport(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setReport(true)}>
              Report a change
            </button>
          )}
        </>
      )}
    </div>
  );
}
