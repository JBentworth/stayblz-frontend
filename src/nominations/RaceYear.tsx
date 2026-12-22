import { useState } from "react";
import { Link } from "react-router-dom";
import { dayLabel, eventGroup, eventLabel, moneyCents, todayIso } from "./format";
import { payTone, raceYearMonths, raceYearSummary, type RaceYearRow } from "./raceYearUtils";
import { PayActions } from "./ui";

/** Season summary and month timeline for one horse. The race cards sit underneath. */
export default function RaceYear({
  horseId,
  rows,
  canEdit,
  onPaid,
}: {
  horseId: string;
  rows: RaceYearRow[];
  canEdit: boolean;
  onPaid: (deadlineId: string) => void;
}) {
  const today = todayIso();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const summary = raceYearSummary(rows, year, today);
  const months = raceYearMonths(rows, year);
  const next = summary.next;

  return (
    <div className="nom-year" id="race-year">
      <div className="nom-year-head">
        <h3 className="nom-year-title"><span>Race</span><span>year</span></h3>
        <div className="nom-year-switch" role="group" aria-label="Race year">
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setYear((value) => value - 1)}>
            Previous
          </button>
          <p className="nom-year-current">{year}</p>
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setYear((value) => value + 1)}>
            Next
          </button>
        </div>
      </div>
      <div className="nom-year-grid">
        <article className="nom-year-stat gx-glass">
          <p>Nominated to</p>
          <strong>
            {summary.raceCount} {summary.raceCount === 1 ? "race" : "races"}
          </strong>
        </article>
        <article className="nom-year-stat gx-glass">
          <p>Next payment</p>
          {summary.allPaidUp ? (
            <strong className="is-paid">All paid up</strong>
          ) : next ? (
            <>
              <strong>{next.raceName}</strong>
              <span>
                {dayLabel(next.date)}
                {next.amountCents != null ? ` · ${moneyCents(next.amountCents)}` : ""}
              </span>
              {next.date && next.date < todayIso() ? null : (
              <PayActions
                raceId={next.raceId}
                horseId={horseId}
                deadlineId={next.deadlineId}
                payeeName={next.payeeName}
                paymentUrl={next.paymentUrl}
                howToPay={next.howToPay}
                status={next.paymentStatus ?? "unpaid"}
                canMark={canEdit}
                onMarked={() => onPaid(next.deadlineId)}
              />
              )}
            </>
          ) : summary.mailed ? (
            <strong className="is-mailed">Check in the mail</strong>
          ) : (
            <strong>No payment coming up</strong>
          )}
        </article>
        <article className="nom-year-stat gx-glass">
          <p>Paid this year</p>
          <strong className="is-paid">{moneyCents(summary.paidCents)}</strong>
        </article>
        <article className="nom-year-stat gx-glass">
          <p>Still owed</p>
          <strong className={summary.owedCents > 0 ? "is-owed" : summary.mailed ? "is-mailed" : "is-paid"}>
            {summary.owedCents > 0 ? moneyCents(summary.owedCents) : summary.mailed ? "Check in the mail" : "All paid up"}
          </strong>
        </article>
      </div>
      <ol className="nom-year-months">
        {months.map((month) => (
          <li key={month.key}>
            <h4>{month.label}</h4>
            <ul>
              {month.rows.map((row) => {
                const tone = payTone(row, today);
                return (
                  <li key={row.id}>
                    <Link className={`nom-year-row is-${tone}`} to={`/nominations/races/${row.raceId}`}>
                      <span className="nom-year-date">{dayLabel(row.date, "Date not stated")}</span>
                      <span className="nom-year-race">{row.raceName}</span>
                      <span className={`nom-badge is-${eventGroup(row.kind)}`}>{eventLabel(row.kind)}</span>
                      {tone !== "plain" ? (
                        <span className="nom-year-pay">
                          <span className={`nom-year-status is-${tone}`}>{tone === "paid" ? "Paid" : tone === "mailed" ? "Mailed" : tone === "missed" ? "Missed" : "Due"}</span>
                          {row.amountCents != null ? <span className="nom-year-amount">{moneyCents(row.amountCents)}</span> : null}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {!months.length ? <p className="nom-lead">Nothing is scheduled in {year}.</p> : null}
    </div>
  );
}
