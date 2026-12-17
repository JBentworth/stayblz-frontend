import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useFeatures } from "../../features/flags";
import { ApiError } from "../../api";
import { paymentApi } from "../payments/api";
import { FINAL_PAYMENT, mailedStatus, mailQuote, money, startMail, type MailQuote } from "./api";

type Horse = { id: string; name: string };

/** The owner opens this. It is never selected for them. */
export function MailOffer({ raceId, raceName, horses, deadlineId }: { raceId: string; raceName: string; horses: Horse[]; deadlineId?: string }) {
  const { nominationMail, nominationManualPayments } = useFeatures();
  const [horseId, setHorseId] = useState(horses[0]?.id ?? "");
  const [quote, setQuote] = useState<MailQuote | null>(null);
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const horse = horses.find((item) => item.id === horseId) ?? horses[0];

  useEffect(() => {
    if (!nominationMail || !horse) return;
    let live = true;
    setQuote(null);
    mailQuote(horse.id, raceId)
      .then((next) => {
        if (live) setQuote(next);
      })
      .catch(() => {
        if (live) setQuote({ available: false, reason: "Mailing couldn't be checked just now.", nominationAmount: null, mailingCost: null, fee: 9, total: null, payee: null, mailTo: null, estDelivery: null });
      });
    return () => {
      live = false;
    };
  }, [nominationMail, horse?.id, raceId]);

  useEffect(() => {
    if (!nominationManualPayments || !horse) return;
    let live = true;
    paymentApi.timeline(horse.id).then((body) => {
      if (!live) return;
      const stake = body.stakes.find((item) => item.raceId === raceId);
      const target = deadlineId
        ? stake?.installments.find((item) => item.id === deadlineId)
        : stake?.installments.find((item) => item.amountCents != null && item.amountCents > 0) ?? stake?.installments[0];
      setBlocked(!!target && target.status !== "due" && target.status !== "missed");
    }).catch(() => {
      if (live) setBlocked(false);
    });
    return () => {
      live = false;
    };
  }, [deadlineId, nominationManualPayments, horse?.id, raceId]);

  if (blocked) return null;
  if (!nominationMail || !horse || !quote) return null;
  if (!quote.available) return <p className="nom-mail-reason">{quote.reason}</p>;

  return (
    <div className="nom-mail-offer">
      {mailedStatus(quote.mailing?.status) ? <span className="nom-mail-chip">Mailed</span> : null}
      <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setOpen(true)}>
        Mail it for me
      </button>
      {open ? (
        <MailSheet
          raceId={raceId}
          raceName={raceName}
          horses={horses}
          horseId={horse.id}
          quote={quote}
          onHorse={(id) => setHorseId(id)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

function MailSheet({
  raceId,
  raceName,
  horses,
  horseId,
  quote,
  onHorse,
  onClose,
}: {
  raceId: string;
  raceName: string;
  horses: Horse[];
  horseId: string;
  quote: MailQuote;
  onHorse: (id: string) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<"horse" | "review" | "breakdown">(horses.length > 1 ? "horse" : "review");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const horse = horses.find((item) => item.id === horseId) ?? horses[0];

  async function pay() {
    if (busy || !horse || !agreed) return;
    setBusy(true);
    setError("");
    try {
      const started = await startMail(horse.id, raceId, new Date().toISOString());
      if (started.checkoutUrl) {
        window.location.assign(started.checkoutUrl);
        return;
      }
      if (started.mailingId) window.location.assign(`/nominations/mail/${started.mailingId}`);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The payment page couldn't be opened.");
      setBusy(false);
    }
  }

  return createPortal(
    <div className="nom-mail-back" role="presentation" onMouseDown={onClose}>
      <div
        className="nom-mail-sheet"
        role="dialog"
        aria-labelledby="mail-sheet-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="nom-mail-bar">
          <h2 id="mail-sheet-title">Mail it for me</h2>
          <button type="button" className="nom-btn nom-btn-quiet" onClick={onClose}>
            Close
          </button>
        </div>
        {step === "horse" ? (
          <div className="nom-mail-step">
            <p>Which horse is this nomination for?</p>
            <div className="nom-mail-horses">
              {horses.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="nom-btn"
                  aria-pressed={item.id === horse.id}
                  onClick={() => {
                    onHorse(item.id);
                    setStep("review");
                  }}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {step === "review" ? (
          <div className="nom-mail-step">
            <p className="nom-mail-kicker">Review</p>
            <dl className="nom-mail-facts">
              <div><dt>Horse</dt><dd>{horse?.name}</dd></div>
              <div><dt>Race</dt><dd>{raceName}</dd></div>
              <div><dt>Payee</dt><dd>{quote.payee}</dd></div>
              <div><dt>Mail to</dt><dd>{quote.mailTo?.address}</dd></div>
              {quote.estDelivery ? <div><dt>Estimated delivery</dt><dd>{quote.estDelivery}</dd></div> : null}
            </dl>
            <p>We'll mail the nomination and a check for the nomination amount. You pay the nomination, postage, and a $9 fee.</p>
            <button type="button" className="nom-btn nom-btn-glass" onClick={() => setStep("breakdown")}>
              Continue
            </button>
          </div>
        ) : null}
        {step === "breakdown" ? (
          <div className="nom-mail-step">
            <p className="nom-mail-kicker">Amount</p>
            <ul className="nom-mail-lines">
              <li><span>Nomination</span><strong>{money(quote.nominationAmount)}</strong></li>
              <li><span>Mailing & postage</span><strong>{money(quote.mailingCost)}</strong></li>
              <li><span>Stayblz fee $9.00</span><strong>{money(quote.fee)}</strong></li>
              <li><span>Total</span><strong>{money(quote.total)}</strong></li>
            </ul>
            <button type="button" className="nom-mail-ack" aria-pressed={agreed} onClick={() => setAgreed((on) => !on)}>
              <span className="nom-mail-switch" aria-hidden="true"><i /></span>
              <span>{FINAL_PAYMENT}</span>
            </button>
            {error ? <p role="alert">{error}</p> : null}
            <button type="button" className="nom-btn nom-btn-glass" onClick={() => void pay()} disabled={busy || !agreed}>
              {busy ? "Opening payment…" : `Pay ${money(quote.total)}`}
            </button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
