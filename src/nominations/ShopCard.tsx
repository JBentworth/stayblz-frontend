import { useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import type { RaceSummary } from "./api";
import { dayLabel, dueNowLine, moneyCents, purseLine, raceDateLine, shopEligibility } from "./format";
import { statusLabel, type InstallmentStatus } from "./payments/api";

const PAID = new Set(["paid_stayblz", "paid_manual", "missed", "not_eligible", "due"]);

function paidWords(status: string): string {
  return PAID.has(status) ? statusLabel(status as InstallmentStatus) : "";
}

/** One stakes race. The name leads. Unknown amounts, dates, and distances stay off the card. */
export default function ShopCard({ race }: { race: RaceSummary }) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const eligibility = shopEligibility(race);
  const purse = purseLine(race.purseAddedCents, race.purseEstimatedCents);
  const due = dueNowLine(race.nextAmountCents, race.nextDueOn);
  const query = race.nextDeadlineId ? `?deadlineId=${encodeURIComponent(race.nextDeadlineId)}` : "";
  return (
    <article className="nom-shop-card gx-glass">
      <h3>
        <Link to={`/nominations/races/${race.id}`}>{race.name}</Link>
      </h3>
      {race.trackName ? <p className="nom-meta">{race.trackName}</p> : null}
      <p>{race.finalsText ? `Finals ${race.finalsText}` : raceDateLine(race.raceDateStart)}</p>
      {race.trialsText ? <p>Trials {race.trialsText}</p> : null}
      {race.distance ? <p>{race.distance}</p> : null}
      {eligibility ? <p>{eligibility}</p> : null}
      {race.eligibilityNote ? <p>{race.eligibilityNote}</p> : null}
      {purse ? <p>{purse.label} {purse.amount}</p> : null}
      {race.horse?.eligibility ? <p className="nom-shop-horse">{race.horse.eligibility}</p> : null}
      {race.horse?.payment ? <p className="nom-shop-horse">{race.horse.payment}</p> : null}
      {due ? <p className="nom-shop-due">{due}</p> : null}
      {race.nextLabel ? <p className="nom-meta">Next: {race.nextLabel}</p> : null}
      {race.deadlines.length > 0 ? (
        <div>
          <button type="button" className="nom-btn nom-btn-quiet" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            See payment schedule
          </button>
          {open ? (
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
          ) : null}
        </div>
      ) : null}
      {race.programUrl ? (
        <a className="nom-btn nom-btn-quiet" href={race.programUrl} target="_blank" rel="noreferrer">View official program</a>
      ) : null}
      <Link className="nom-btn" to={`/nominations/races/${race.id}/pay${query}`}>Nominate a horse</Link>
    </article>
  );
}
