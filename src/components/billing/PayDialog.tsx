import { useEffect, useRef, useState } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import MethodPicker, { FieldsError, initialChoice, methodIdFor, type MethodChoice } from "./MethodPicker";
import TestModeNotice from "./TestModeNotice";
import type { FieldsHandle } from "./CardFields";
import { useBankCheck } from "./processor/bankCheck";
import { testTag, useProcessor } from "./processor/processor";
import { billingApi, money, newKey, unknownOutcome, type Invoice, type Overview } from "./billingApi";
import CardFeeLines from "./CardFeeLines";
import { feeAcceptance, feeQuoteActive, requestPayQuote, type PayQuote } from "./cardFeeQuote";
import "./billing.css";

/** Pay a bill (a stable's invoice, or a plan's unpaid invoice) with a saved or new card / bank account. */
export default function PayDialog({
  invoice,
  subscriptionId,
  onClose,
  onPaid,
}: {
  invoice: Pick<Invoice, "id" | "number" | "due" | "allowCard" | "allowBank" | "stableName" | "issuer" | "payToken">;
  /** Paying a plan's invoice: also makes this card the plan's card. */
  subscriptionId?: string;
  onClose: () => void;
  onPaid: (message: string) => void;
}) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [choice, setChoice] = useState<MethodChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<string>();
  const [quote, setQuote] = useState<PayQuote | null>(null);
  const shownQuote = useRef<PayQuote | null>(null);
  const key = useRef(newKey());
  const fields = useRef<FieldsHandle>(null);
  const bankCheck = useBankCheck();
  const processor = useProcessor();
  const allow = { card: invoice.allowCard, bank: invoice.allowBank };

  useEffect(() => {
    billingApi
      .overview()
      .then((o) => {
        setOverview(o);
        setChoice(initialChoice(o.methods, o.profile?.defaultMethodId, allow));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Billing couldn't be loaded."));
  }, []);

  async function quoteChoice(methodId: string, type: "card" | "bank") {
    if (invoice.issuer !== "stable" || type !== "card") {
      setQuote(null);
      shownQuote.current = null;
      return null;
    }
    const body = { methodId, type };
    let next = await requestPayQuote(`/api/billing/invoices/${invoice.id}/quote`, body);
    if (!next && invoice.payToken) next = await requestPayQuote(`/api/pay/${encodeURIComponent(invoice.payToken)}/quote`, body);
    if (feeQuoteActive(next) && next) {
      setQuote(next);
      shownQuote.current = next;
      return next;
    }
    setQuote(null);
    shownQuote.current = null;
    return next;
  }

  useEffect(() => {
    if (!choice || !overview) return;
    if (choice.mode !== "saved") {
      setQuote(null);
      shownQuote.current = null;
      return;
    }
    const method = overview.methods.find((item) => item.id === choice.id);
    if (!method) return;
    void quoteChoice(method.id, method.type).catch(() => {
      setQuote(null);
      shownQuote.current = null;
    });
    // Quote when the saved method changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice, overview, invoice.id, invoice.payToken, invoice.issuer]);

  async function pay() {
    if (!choice || busy) return;
    setError("");
    setErrorField(undefined);
    setBusy(true);
    try {
      const methodId = await methodIdFor(choice, fields);
      if (choice.mode === "new") setChoice({ mode: "saved", id: methodId });
      const saved = overview?.methods.find((item) => item.id === methodId);
      const type = saved?.type ?? (choice.mode === "new" ? choice.value.kind : "card");
      if (!subscriptionId) {
        const seen = shownQuote.current;
        const next = await quoteChoice(methodId, type);
        if (feeQuoteActive(next) && next) {
          const same = !!seen && seen.cardFeeCents === next.cardFeeCents && seen.totalCents === next.totalCents;
          if (!same) {
            setBusy(false);
            return;
          }
        }
      }
      const accept = subscriptionId ? {} : feeAcceptance(shownQuote.current);
      const r = subscriptionId
        ? await billingApi.paySubscription(subscriptionId, { methodId, key: key.current })
        : await billingApi.payInvoice(invoice.id, { methodId, key: key.current, ...accept });
      // The bank wants a check first (3-D Secure): finish it, then see how the payment ended.
      const after = r.action ? await bankCheck(r.action, (t) => billingApi.checkPayment(r.action!.paymentId, t)) : null;
      const payment = after?.payment ?? r.payment;
      onPaid(
        after?.action
          ? "We're waiting for your bank to confirm the payment. The bill is marked paid as soon as it does."
          : payment.status === "processing"
            ? `Your bank payment of ${money(payment.amount)} is on its way. We'll mark the bill paid when it clears.`
            : `Paid ${money(payment.amount)}${invoice.number ? ` for ${invoice.number}` : ""}${testTag(processor)}.`,
      );
    } catch (e) {
      if (e instanceof FieldsError) setErrorField(e.field);
      if (!unknownOutcome(e)) key.current = newKey();
      setError(unknownOutcome(e) ? "We couldn't confirm the payment yet. Please don't pay again: check back in a minute." : e instanceof Error ? e.message : "The payment didn't go through.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal label={`Pay ${invoice.number ?? "bill"}`} onClose={busy ? () => undefined : onClose} className="modal-wide gx-layer bl-dialog">
      <DialogHead kicker={invoice.issuer === "stable" ? (invoice.stableName ?? "BILL") : "STAYBLZ"} title={`Pay ${money(feeQuoteActive(quote) && quote ? quote.totalCents : invoice.due)}`} onClose={busy ? undefined : onClose} />
      <form
        className="dlg bl-checkout"
        onSubmit={(e) => {
          e.preventDefault();
          void pay();
        }}
      >
        <TestModeNotice compact />
        {!overview || !choice ? (
          error ? null : <p role="status" className="bl-muted">Loading your cards…</p>
        ) : (
          <MethodPicker methods={overview.methods} defaultId={overview.profile?.defaultMethodId} choice={choice} onChange={setChoice} allowCard={allow.card} allowBank={allow.bank} disabled={busy} errorField={errorField} fieldsRef={fields} />
        )}
        <CardFeeLines quote={quote} />
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !choice}>
            {busy ? "Paying…" : `Pay ${money(feeQuoteActive(quote) && quote ? quote.totalCents : invoice.due)}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
