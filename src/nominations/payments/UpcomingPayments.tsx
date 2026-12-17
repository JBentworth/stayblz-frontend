import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../../features/flags";
import { moneyCents } from "../format";
import { paymentApi, type PaymentView } from "./api";
import MarkPaidSheet from "./MarkPaidSheet";

/** Payments due in the next 30 days, across the owner's horses. */
export default function UpcomingPayments() {
  const flags = useFeatures();
  const [payments, setPayments] = useState<PaymentView[] | null>(null);
  const [total, setTotal] = useState(0);
  const [hidden, setHidden] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<PaymentView | null>(null);

  useEffect(() => {
    if (!flags.nominationManualPayments) return;
    let live = true;
    paymentApi.upcoming().then((body) => {
      if (!live) return;
      setPayments(body.payments);
      setTotal(body.totalCents);
      setHidden(body.hiddenAmounts);
    }).catch(() => {
      if (live) setPayments([]);
    });
    return () => {
      live = false;
    };
  }, [attempt, flags.nominationManualPayments]);

  if (!flags.nominationManualPayments || !payments) return null;

  return (
    <section className="nom-upcoming gx-glass" aria-labelledby="nom-upcoming-title">
      <p className="nom-kicker">Upcoming payments</p>
      <h2 id="nom-upcoming-title">Due in the next 30 days</h2>
      <p className="nom-next-amount">{moneyCents(total)}</p>
      {hidden > 0 ? <p className="nom-meta">{hidden} {hidden === 1 ? "payment has" : "payments have"} no amount on the schedule.</p> : null}
      {payments.length === 0 ? <p className="nom-meta">Nothing is due in the next 30 days.</p> : null}
      <ol>
        {payments.map((item) => (
          <li key={`${item.horseId}:${item.deadlineId}`}>
            <strong>{item.horseName}</strong>
            <span>{[item.trackName, item.raceName, item.label].filter(Boolean).join(" · ")}</span>
            <span>{[item.dueOn, item.amountCents == null ? "" : moneyCents(item.amountCents), item.daysLeft == null ? "" : `${item.daysLeft} days left`].filter(Boolean).join(" · ")}</span>
            <span className="nom-choice">
              {flags.nominationPay ? <Link className="nom-btn" to={`/nominations/races/${item.raceId}/pay?deadlineId=${item.deadlineId}&horseId=${item.horseId}`}>Pay</Link> : null}
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setSheet(item)}>Mark as paid</button>
            </span>
          </li>
        ))}
      </ol>
      {sheet ? (
        <MarkPaidSheet
          installment={{
            horseId: sheet.horseId,
            raceId: sheet.raceId,
            deadlineId: sheet.deadlineId,
            installmentKey: sheet.installmentKey,
            label: sheet.label,
            amountCents: sheet.amountCents,
          }}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); setAttempt((n) => n + 1); }}
        />
      ) : null}
    </section>
  );
}
