import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../api";
import { useFeatures } from "../../features/flags";
import { moneyCents } from "../format";
import { MailOffer } from "../mail/MailSheet";
import { paymentApi, statusLabel, type Installment, type PaymentView, type StakeTimeline } from "./api";
import MarkPaidSheet, { type SheetInstallment } from "./MarkPaidSheet";
import "./payments.css";

function daysText(days: number | null) {
  if (days == null) return "";
  if (days === 0) return "Due today";
  if (days === 1) return "1 day left";
  if (days > 1) return `${days} days left`;
  return "";
}

function rowInstallment(horseId: string, raceId: string, item: Installment): SheetInstallment {
  return {
    horseId,
    raceId,
    deadlineId: item.id,
    installmentKey: item.key,
    label: item.label,
    amountCents: item.amountCents,
    record: item.record,
  };
}

export default function HorsePayments({ horseId, horseName }: { horseId: string; horseName: string }) {
  const flags = useFeatures();
  const [stakes, setStakes] = useState<StakeTimeline[] | null>(null);
  const [next, setNext] = useState<PaymentView | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<SheetInstallment | null>(null);

  useEffect(() => {
    if (!flags.nominationManualPayments) return;
    let live = true;
    setError("");
    paymentApi.timeline(horseId).then((body) => {
      if (!live) return;
      setStakes(body.stakes);
      setNext(body.next);
    }).catch((reason) => {
      if (!live) return;
      setError(reason instanceof ApiError ? reason.message : "Payments couldn't be loaded.");
    });
    return () => {
      live = false;
    };
  }, [flags.nominationManualPayments, horseId, attempt]);

  if (!flags.nominationManualPayments) return null;
  const payable = next?.status === "due";

  return (
    <div className="nom-pay-home">
      {error ? (
        <div className="nom-empty gx-glass">
          <p role="alert">{error}</p>
          <button type="button" className="nom-btn" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
        </div>
      ) : null}
      {!stakes && !error ? <p className="nom-meta">Loading payments…</p> : null}
      {next ? (
        <article className="nom-next gx-glass">
          <p className="nom-kicker">Next payment</p>
          <h3>{next.label || "Payment"}</h3>
          <p>{[next.trackName, next.raceName].filter(Boolean).join(" · ")}</p>
          {next.amountCents == null ? null : <p className="nom-next-amount">{moneyCents(next.amountCents)}</p>}
          <p className="nom-meta">{[next.dueOn, daysText(next.daysLeft), statusLabel(next.status)].filter(Boolean).join(" · ")}</p>
          <div className="nom-choice">
            {payable && next.amountCents != null && flags.nominationPay ? (
              <Link className="nom-btn" to={`/nominations/races/${next.raceId}/pay?deadlineId=${next.deadlineId}&horseId=${horseId}`}>Pay</Link>
            ) : null}
            {payable && next.amountCents != null && flags.nominationMail ? (
              <MailOffer raceId={next.raceId} raceName={next.raceName} horses={[{ id: horseId, name: horseName }]} deadlineId={next.deadlineId} />
            ) : null}
            {next.status === "due" || next.status === "missed" ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setSheet({
                horseId,
                raceId: next.raceId,
                deadlineId: next.deadlineId,
                installmentKey: next.installmentKey,
                label: next.label,
                amountCents: next.amountCents,
              })}>Mark as paid</button>
            ) : null}
          </div>
        </article>
      ) : null}
      {stakes?.map((stake) => (
        <section key={stake.raceId} className="nom-timeline">
          <h3>{stake.raceName}</h3>
          <p className="nom-meta">{stake.trackName}</p>
          <ol>
            {stake.installments.map((item) => (
              <li key={item.id} className="nom-installment gx-glass">
                <div>
                  <strong>{item.label || item.kind}</strong>
                  <span className={`nom-badge is-${item.status}`}>{statusLabel(item.status)}</span>
                </div>
                <p className="nom-meta">{[item.dueOn, item.amountCents == null ? "" : moneyCents(item.amountCents)].filter(Boolean).join(" · ")}</p>
                {item.status === "due" || item.status === "missed" ? (
                  <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setSheet(rowInstallment(horseId, stake.raceId, item))}>Mark as paid</button>
                ) : null}
                {item.status === "paid_manual" && item.record ? (
                  <div className="nom-choice">
                    <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setSheet(rowInstallment(horseId, stake.raceId, item))}>Edit</button>
                    <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void paymentApi.remove(item.record!.id).then(() => setAttempt((n) => n + 1))}>Delete</button>
                  </div>
                ) : null}
                {item.status === "due" && item.amountCents != null && flags.nominationPay ? (
                  <Link className="nom-btn" to={`/nominations/races/${stake.raceId}/pay?deadlineId=${item.id}&horseId=${horseId}`}>Pay</Link>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ))}
      {sheet ? <MarkPaidSheet installment={sheet} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); setAttempt((n) => n + 1); }} /> : null}
    </div>
  );
}
