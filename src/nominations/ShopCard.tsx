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
export default function ShopCard({ race, horses, selectedHorse }: { race: RaceSummary; horses: number | null; selectedHorse: string }) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const [addHorse, setAddHorse] = useState(false);
  const eligibility = shopEligibility(race);
  const grade = gradeLine(race.grade);
  const purses = purseFace(race.addedMoneyCents, race.estimatedPurseCents);
  const fallbackPurse = purses.length ? null : purseLine(race.purseAddedCents, race.purseEstimatedCents);
  const due = dueNowLine(race.nextAmountCents, race.nextDueOn);
  const payQuery = new URLSearchParams();
  if (race.nextDeadlineId) payQuery.set("deadlineId", race.nextDeadlineId);
  if (selectedHorse) payQuery.set("horse", selectedHorse);
  const payHref = `/nominations/races/${race.id}/pay${payQuery.toString() ? `?${payQuery}` : ""}`;
  const showHorse = Boolean(selectedHorse);
  const late = race.deadlines.filter((item) => LATE.has(item.kind));
  const trials = [race.trialsText ? `Trials ${race.trialsText}` : "", race.finalsText ? `Finals ${race.finalsText}` : ""].filter(Boolean);
  const conditions = [race.eligibilityNote, race.stateBred ? `${race.stateBred}-bred` : ""].filter(Boolean);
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
      {showHorse && race.horse?.eligibility ? <p className="nom-shop-horse">{race.horse.eligibility}</p> : null}
      {showHorse && race.horse?.payment ? <p className="nom-shop-horse">{race.horse.payment}</p> : null}
      {due ? <p className="nom-shop-due">{due}</p> : null}
      <div>
        <button type="button" className="nom-btn nom-btn-quiet" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          See payment schedule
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
            ) : (
              <p>The payment schedule hasn't been published.</p>
            )}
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
      {horses === 0 ? (
        <button type="button" className="nom-btn" onClick={() => setAddHorse(true)}>Nominate a horse</button>
      ) : (
        <Link className="nom-btn" to={payHref}>Nominate a horse</Link>
      )}
      {addHorse ? <AddHorseSheet onClose={() => setAddHorse(false)} /> : null}
    </article>
  );
}

function AddHorseSheet({ onClose }: { onClose: () => void }) {
  return (
    <div className="nom-sheet-back" onClick={onClose}>
      <div className="nom-sheet gx-glass nom-add-horse" role="dialog" aria-labelledby="nom-add-horse-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="nom-add-horse-title">Add your horse to nominate</h2>
        <p>Nominations are for a horse you own. Add one, then come back to this race.</p>
        <Link className="nom-btn" to="/account/horses?edit=new">Add horse</Link>
        <button type="button" className="nom-btn nom-btn-quiet" onClick={onClose}>Back to races</button>
      </div>
    </div>
  );
}
