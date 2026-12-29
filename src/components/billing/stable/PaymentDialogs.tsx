import { useEffect, useRef, useState } from "react";
import Modal from "../../Modal";
import DialogHead from "../../ui/DialogHead";
import CardFields, { emptyCard, type FieldsHandle } from "../CardFields";
import { cardPayload } from "../TestCardFields";
import { testTag, useProcessor } from "../processor/processor";
import TestModeNotice from "../TestModeNotice";
import { centsToInput, clientCardFee, methodLabel, money, newKey, offlineLabel, parseDollars, percent, unknownOutcome, type Invoice, type Payment } from "../billingApi";
import CardFeeLines from "../CardFeeLines";
import { feeAcceptance, feeQuoteActive, requestPayQuote, type PayQuote } from "../cardFeeQuote";
import { useStableBilling, type Rate } from "./stableBillingApi";
import { useConfirm } from "../../ui/Confirm";
import { ApiError } from "../../../api";

const INVOICE_CHANGED_PAY = "This invoice changed. The new total is shown. Check it and try again.";

const feeOf = (r: Rate | undefined, amount: number) => {
  if (!r) return 0;
  let v = Math.floor((amount * r.bps + 5000) / 10000) + r.fixed;
  if (r.cap) v = Math.min(v, r.cap);
  return Math.max(0, Math.min(v, amount));
};

/** Take a payment for an invoice: a card read out over the phone, the card reader, or money received another way. */
export function TakePaymentDialog({
  invoice,
  fees,
  startAs = "offline",
  cardsOn = true,
  onClose,
  onDone,
  onInvoiceChanged,
}: {
  invoice: Invoice;
  fees: Record<string, Rate> | undefined;
  /** Check and cash come first. Card is used when the trainer taps Charge a card. */
  startAs?: "keyed" | "offline";
  /** False until this barn finishes payments setup. Card choices stay off then. */
  cardsOn?: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
  onInvoiceChanged?: () => void;
}) {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const [live, setLive] = useState(invoice);
  const cardOk = cardsOn && live.allowCard;
  const [how, setHow] = useState<"keyed" | "reader" | "offline">(startAs === "keyed" && cardsOn && invoice.allowCard ? "keyed" : "offline");
  const dialogTitle = how === "offline" ? "Record check or cash" : "Charge a card";
  const [card, setCard] = useState(emptyCard("card"));
  const [field, setField] = useState<string>();
  const [kind, setKind] = useState("check");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState(centsToInput(invoice.due));
  const [reader, setReader] = useState<"approve" | "decline">("approve");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef(newKey());
  const fields = useRef<FieldsHandle>(null);
  const processor = useProcessor();
  const [quote, setQuote] = useState<PayQuote | null>(null);
  const shownQuote = useRef<PayQuote | null>(null);
  // The simulated reader is the test processor's; a real reader pairs through the processor's own kit (not built yet).
  const readerAvailable = processor.provider === "test";
  const fee = how === "offline" ? 0 : feeOf(fees?.[how], live.due);
  const chargeTotal = feeQuoteActive(quote) && quote ? quote.totalCents : live.due;

  async function refreshChangedInvoice() {
    const next = (await billing.invoice(live.id)).invoice;
    setLive(next);
    setAmount(centsToInput(next.due));
    setQuote(null);
    shownQuote.current = null;
    onInvoiceChanged?.();
    const token = how === "reader" ? (reader === "approve" ? "tok_visa" : "tok_declined") : cardPayload(card).payload?.token;
    if (how !== "offline" && token) {
      const quoted = await requestPayQuote(`/api/workspace/billing/invoices/${next.id}/quote`, { token, paymentMethod: token, channel: how, type: "card" }).catch(() => null);
      if (feeQuoteActive(quoted) && quoted) {
        setQuote(quoted);
        shownQuote.current = quoted;
      }
    }
    setError(INVOICE_CHANGED_PAY);
  }

  useEffect(() => {
    setLive(invoice);
  }, [invoice]);

  useEffect(() => {
    if (how === "offline") {
      setQuote(null);
      shownQuote.current = null;
      return;
    }
    const token = how === "reader" ? (reader === "approve" ? "tok_visa" : "tok_declined") : cardPayload(card).payload?.token;
    if (!token) return;
    let gone = false;
    void requestPayQuote(`/api/workspace/billing/invoices/${live.id}/quote`, { token, paymentMethod: token, channel: how, type: "card" })
      .then((next) => {
        if (gone) return;
        if (feeQuoteActive(next) && next) {
          setQuote(next);
          shownQuote.current = next;
        } else {
          setQuote(null);
          shownQuote.current = null;
        }
      })
      .catch(() => {
        if (!gone) {
          setQuote(null);
          shownQuote.current = null;
        }
      });
    return () => {
      gone = true;
    };
    // refreshChangedInvoice closes over the current card and method.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [how, reader, card, live.id]);

  async function take() {
    setError("");
    setField(undefined);
    let body: Record<string, unknown>;
    if (how === "offline") {
      const cents = parseDollars(amount);
      if (cents === null || cents <= 0) return setError("Enter the amount received.");
      if (cents > live.due) return setError(`That's more than the ${money(live.due)} due.`);
      body = { channel: "offline", offlineKind: kind, reference, amountCents: cents, key: key.current };
    } else if (how === "reader") {
      // Test mode: the reader is simulated (a real one connects through the payment processor).
      body = { channel: "reader", token: reader === "approve" ? "tok_visa" : "tok_declined", key: key.current };
    } else {
      // Used once for this bill, never saved.
      const check = fields.current ? await fields.current.collect({ purpose: "pay" }) : { error: "The card form isn't ready yet. Try again in a moment." };
      if (!check.payload) {
        setField(check.field);
        return setError(check.error ?? "Check the card.");
      }
      body = { channel: "keyed", token: check.payload.token, key: key.current };
    }
    if (how !== "offline") {
      const token = typeof body.token === "string" ? body.token : "";
      const next = await requestPayQuote(`/api/workspace/billing/invoices/${live.id}/quote`, { token, paymentMethod: token, channel: how, type: "card" }).catch(() => null);
      if (feeQuoteActive(next) && next) {
        const seen = shownQuote.current;
        const same = !!seen && seen.cardFeeCents === next.cardFeeCents && seen.totalCents === next.totalCents;
        setQuote(next);
        shownQuote.current = next;
        if (!same) return;
      } else {
        setQuote(null);
        shownQuote.current = null;
      }
      Object.assign(body, feeAcceptance(shownQuote.current));
    }
    const who = live.billTo?.name || "the client";
    const recorded = how === "offline" ? parseDollars(amount) : null;
    const ok = await confirm({
      title: how === "offline" ? `Record ${money(recorded ?? 0)} from ${who}?` : `Charge ${money(chargeTotal)} to this card?`,
      message:
        how === "offline"
          ? `This records a ${offlineLabel[kind] ?? "payment"} you already received. No card is charged.`
          : `${who} is charged ${money(chargeTotal)}. This moves money.`,
      confirmLabel: how === "offline" ? "Record payment" : `Charge ${money(chargeTotal)}`,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await billing.takePayment(live.id, body);
      if ((r as { action?: unknown }).action)
        return setError("The card's bank wants the card holder to confirm this payment. Send them the pay link instead.");
      onDone(how === "offline" ? `${money(r.payment.amount)} recorded.` : `${money(r.payment.amount)} paid by card${testTag(processor)}.`);
    } catch (e) {
      if (e instanceof ApiError && e.code === "invoice_changed") {
        try {
          await refreshChangedInvoice();
        } catch {
          setError(INVOICE_CHANGED_PAY);
        }
        return;
      }
      if (!unknownOutcome(e)) key.current = newKey();
      setError(unknownOutcome(e) ? "We couldn't confirm the payment yet. Don't charge again: check this invoice in a minute." : e instanceof Error ? e.message : "The payment didn't go through.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal label={dialogTitle} onClose={busy ? () => undefined : onClose} className="modal-wide gx-layer bl-dialog">
      <DialogHead kicker={live.number ?? "INVOICE"} title={`${dialogTitle} · ${money(live.due)} due`} onClose={busy ? undefined : onClose} />
      <form
        className="dlg bl-checkout"
        onSubmit={(e) => {
          e.preventDefault();
          void take();
        }}
      >
        <div className="bl-seg" role="radiogroup" aria-label="How">
          <button type="button" role="radio" aria-checked={how === "offline"} className={how === "offline" ? "is-on" : ""} onClick={() => setHow("offline")}>
            Cash or check
          </button>
          {cardOk && (
            <>
              <button type="button" role="radio" aria-checked={how === "keyed"} className={how === "keyed" ? "is-on" : ""} onClick={() => setHow("keyed")}>
                Card by phone
              </button>
              {readerAvailable && (
                <button type="button" role="radio" aria-checked={how === "reader"} className={how === "reader" ? "is-on" : ""} onClick={() => setHow("reader")}>
                  Card reader
                </button>
              )}
            </>
          )}
        </div>
        {how !== "offline" && <TestModeNotice compact />}
        {how === "keyed" && <CardFields ref={fields} purpose="pay" value={card} onChange={setCard} allowBank={false} errorField={field} disabled={busy} />}
        {how === "reader" && (
          <div className="bl-form">
            <p className="bl-muted">Test mode has a simulated reader. A real reader is paired once a payment processor is connected.</p>
            <div className="bl-seg bl-seg-sm" role="radiogroup" aria-label="Test reader result">
              {(["approve", "decline"] as const).map((r) => (
                <button key={r} type="button" role="radio" aria-checked={reader === r} className={reader === r ? "is-on" : ""} onClick={() => setReader(r)}>
                  {r === "approve" ? "Card approved" : "Card declined"}
                </button>
              ))}
            </div>
          </div>
        )}
        {how === "offline" && (
          <div className="bl-form">
            <div className="bl-row2">
              <label className="bl-field">
                <span>Received as</span>
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  {Object.entries(offlineLabel).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="bl-field">
                <span>Amount ($)</span>
                <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
            </div>
            <label className="bl-field">
              <span className="ld-label">
                Reference <em>Optional, e.g. check number</em>
              </span>
              <input value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} />
            </label>
            <p className="bl-hint">Records money you received outside Stayblz. No fee, and it doesn't go into your Stayblz balance.</p>
          </div>
        )}
        {how !== "offline" && <CardFeeLines quote={quote} />}
        {how !== "offline" && (
          <p className="bl-hint">
            The cardholder is authorizing {money(chargeTotal)}
            {feeQuoteActive(quote) && quote ? ` (${money(quote.invoiceCents)} invoice + ${money(quote.cardFeeCents)} card processing fee)` : ""}.
            Stayblz fee {fees?.[how] ? `(${percent(fees[how].bps)}${fees[how].fixed ? ` + ${money(fees[how].fixed)}` : ""})` : ""}: {money(fee)} · you get {money(live.due - fee)}.
          </p>
        )}
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Working…" : how === "offline" ? "Record payment" : `Charge ${money(chargeTotal)}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const REASONS = [
  ["requested_by_customer", "The client asked"],
  ["service_issue", "Problem with the service"],
  ["duplicate", "Paid twice"],
  ["fraudulent", "Not authorised by the card holder"],
  ["other", "Other"],
] as const;

/** Refund all or part of a payment. Card/bank money goes back to the client; Stayblz's fee isn't returned. */
export function RefundDialog({
  payment,
  refund,
  onClose,
  onDone,
}: {
  payment: Payment;
  refund: (body: Record<string, unknown>) => Promise<unknown>;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const left = payment.amount - payment.refunded;
  const chargedFee = payment.channel === "offline" ? null : clientCardFee(payment);
  const [amount, setAmount] = useState(centsToInput(left));
  const [reason, setReason] = useState("requested_by_customer");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef(newKey());
  const processor = useProcessor();
  return (
    <Modal label="Refund" onClose={busy ? () => undefined : onClose} className="gx-layer bl-dialog" role="alertdialog">
      <DialogHead kicker={payment.channel === "offline" ? "RECORDED PAYMENT" : methodLabel(payment.method) || "PAYMENT"} title={`Refund up to ${money(left)}`} onClose={busy ? undefined : onClose} />
      <form
        className="dlg bl-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const cents = parseDollars(amount);
          if (cents === null || cents <= 0) return setError("Enter the amount to refund.");
          if (cents > left) return setError(`At most ${money(left)} can be refunded.`);
          setBusy(true);
          setError("");
          try {
            const r = (await refund({ amountCents: cents, reason, note, key: key.current })) as { refund?: { status?: string } } | undefined;
            onDone(
              payment.channel === "offline"
                ? `${money(cents)} refund recorded.`
                : r?.refund?.status === "pending"
                  ? `${money(cents)} refund sent. It reaches the client in a few days.`
                  : `${money(cents)} refunded to the client${testTag(processor)}.`,
            );
          } catch (err) {
            if (!unknownOutcome(err)) key.current = newKey();
            setError(err instanceof Error ? err.message : "The refund didn't go through.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="bl-field">
          <span>Amount ($)</span>
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} data-autofocus />
        </label>
        <label className="bl-field">
          <span>Reason</span>
          <select value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="bl-field">
          <span className="ld-label">
            Note <em>Optional</em>
          </span>
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </label>
        <p className="bl-hint">
          {payment.channel === "offline"
            ? "This only records that you gave money back outside Stayblz."
            : chargedFee
              ? `The client was charged ${money(payment.amount)}, including a ${money(chargedFee.fee)} card fee on the ${money(chargedFee.invoiceAmount)} invoice. Refunds go back to the card or bank. It comes out of your balance; Stayblz's fee isn't returned. This can't be undone.`
              : "The money goes back to the client's card or bank in a few days. It comes out of your balance; Stayblz's fee isn't returned. This can't be undone."}
        </p>
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-danger" disabled={busy}>
            {busy ? "Refunding…" : "Refund"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
