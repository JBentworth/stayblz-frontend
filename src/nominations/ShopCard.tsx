import { useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import type { RaceSummary } from "./api";
import { dayLabel, dueNowLine, moneyCents, purseBasisLine, purseEstimateLine, purseFace, purseLine, raceDateLine, shopEligibility } from "./format";
import { statusLabel, type InstallmentStatus } from "./payments/api";

const PAID = new Set(["paid_stayblz", "paid_manual", "missed", "not_eligible", "due"]);
const LATE = new Set(["late_nomination", "late_payment", "double_payment", "double_late", "supplement"]);

function paidWords(status: string): string {
  return PAID.has(status) ? statusLabel(status as InstallmentStatus) : "";
}

function gradeLine(grade: string) {
  const text = grade.trim();
  if (!text) return "";
  if (/black\s*type/i.test(text)) return "Black type";
  return text;
}

/** One stakes race. The face carries the facts. The rest opens in place. Unknown fields stay off. */
export default function ShopCard({ race }: { race: RaceSummary }) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const eligibility = shopEligibility(race);
  const grade = gradeLine(race.grade);
  const purses = purseFace(race.addedMoneyCents, race.estimatedPurseCents);
  const fallbackPurse = purses.length ? null : purseLine(race.purseAddedCents, race.purseEstimatedCents);
  const due = dueNowLine(race.nextAmountCents, race.nextDueOn);
  const query = race.nextDeadlineId ? `?deadlineId=${encodeURIComponent(race.nextDeadlineId)}` : "";
  const late = race.deadlines.filter((item) => LATE.has(item.kind));
  const trials = [race.trialsText ? `Trials ${race.trialsText}` : "", race.finalsText ? `Finals ${race.finalsText}` : ""].filter(Boolean);
  const conditions = [race.eligibilityNote, race.stateBred ? `${race.stateBred}-bred` : ""].filter(Boolean);
  const canOpen = race.deadlines.length > 0 || trials.length > 0 || conditions.length > 0 || late.length > 0 || race.payee || race.bookUrl || race.programUrl;
  return (
    <article className="nom-shop-card gx-glass">
      <h3>
        <Link to={`/nominations/races/${race.id}`}>{race.name}</Link>
      </h3>
      {race.trackName ? <p className="nom-meta">{race.trackName}</p> : null}
      <p>{race.finalsText ? `Finals ${race.finalsText}` : raceDateLine(race.raceDateStart)}</p>
      {race.trialsText ? <p>Trials {race.trialsText}</p> : null}
      {race.distance ? <p>{race.distance}</p> : null}
      {grade ? <p>{grade}</p> : null}
      {eligibility ? <p>{eligibility}</p> : null}
      {race.purseEstimate ? (
        <p className="nom-purse-estimate">
          <span>{purseEstimateLine(race.purseEstimate.amountCents)}</span>
          <small>{purseBasisLine(race.purseEstimate.basisYears)}</small>
        </p>
      ) : (
        <>
          {purses.map((line) => <p key={line}>{line}</p>)}
          {fallbackPurse ? <p>{fallbackPurse.label} {fallbackPurse.amount}</p> : null}
        </>
      )}
      {race.horse?.eligibility ? <p className="nom-shop-horse">{race.horse.eligibility}</p> : null}
      {race.horse?.payment ? <p className="nom-shop-horse">{race.horse.payment}</p> : null}
      {due ? <p className="nom-shop-due">{due}</p> : null}
      {canOpen ? (
        <div>
          <button type="button" className="nom-btn nom-btn-quiet" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            See stakes details
          </button>
          {open ? (
            <div className="nom-shop-more">
              {race.deadlines.length > 0 ? (
                <section>
                  <h4>Payment schedule</h4>
                  <ol className="nom-shop-schedule">
                    {race.deadlines.map((item) => {
                      const mark = flags.nominationManualPayments ? paidWords(item.viewerStatus) : "";
                      return (
                        <li key={item.id || `${item.label}-${item.dueOn}`}>
                          <span>{item.label}</span>
                          {item.amountCents == null ? null : <span>{moneyCents(item.amountCents)}</span>}
                          {item.dueOn ? <span>{dayLabel(item.dueOn, "")}</span> : null}
                          {mark ? <span className={`nom-badge is-${item.viewerStatus}`}>{mark}</span> : null}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ) : null}
              {trials.length > 0 ? (
                <section>
                  <h4>Trials and final</h4>
                  {trials.map((line) => <p key={line}>{line}</p>)}
                </section>
              ) : null}
              {conditions.length > 0 ? (
                <section>
                  <h4>Conditions</h4>
                  {conditions.map((line) => <p key={line}>{line}</p>)}
                </section>
              ) : null}
              {late.length > 0 ? (
                <section>
                  <h4>Late and supplemental</h4>
                  <ul className="nom-shop-schedule">
                    {late.map((item) => (
                      <li key={item.id || item.label}>
                        <span>{item.label}</span>
                        {item.amountCents == null ? null : <span>{moneyCents(item.amountCents)}</span>}
                        {item.dueOn ? <span>{dayLabel(item.dueOn, "")}</span> : null}
                        {item.lateOptionNote ? <span>{item.lateOptionNote}</span> : null}
                        {item.amountNote ? <span>{item.amountNote}</span> : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {race.payee ? (
                <section>
                  <h4>Where to send payment</h4>
                  {race.payee.payableTo || race.payee.name ? <p>{race.payee.payableTo || race.payee.name}</p> : null}
                  {race.payee.address.map((line) => <p key={line}>{line}</p>)}
                </section>
              ) : null}
              {race.bookUrl ? <a className="nom-btn nom-btn-quiet" href={race.bookUrl} target="_blank" rel="noreferrer">View official book</a> : null}
              {race.programUrl && race.programUrl !== race.bookUrl ? (
                <a className="nom-btn nom-btn-quiet" href={race.programUrl} target="_blank" rel="noreferrer">View official program</a>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      <Link className="nom-btn" to={`/nominations/races/${race.id}/pay${query}`}>Nominate a horse</Link>
    </article>
  );
}
