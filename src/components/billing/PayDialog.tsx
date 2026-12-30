import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../../api";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import MethodPicker, { FieldsError, initialChoice, methodIdFor, type MethodChoice } from "./MethodPicker";
import TestModeNotice from "./TestModeNotice";
import type { FieldsHandle } from "./CardFields";
import { cardPayload } from "./TestCardFields";
import { useBankCheck } from "./processor/bankCheck";
import { testTag, useProcessor } from "./processor/processor";
import { billingApi, money, newKey, unknownOutcome, type Invoice, type Overview } from "./billingApi";
import PayCheckoutSummary, { checkoutTotalCents, type PayMethodKind } from "./PayCheckoutSummary";
import { canChargeQuotedTotal, feeAcceptance, parseCardFeeOffer, requestPayQuote, type CardFeeOffer, type PayQuote } from "./cardFeeQuote";
import "./billing.css";

/** Pay a bill (a stable's invoice, or a plan's unpaid invoice) with a saved or new card / bank account. */
export default function PayDialog({
  invoice,
  subscriptionId,
  onClose,
  onPaid,
  onInvoiceChanged,
}: {
  invoice: Pick<Invoice, "id" | "number" | "due" | "allowCard" | "allowBank" | "stableName" | "issuer" | "payToken">;
  /** Paying a plan's invoice: also makes this card the plan's card. */
  subscriptionId?: string;
  onClose: () => void;
  onPaid: (message: string) => void;
  onInvoiceChanged?: () => void;
}) {
  const [due, setDue] = useState(invoice.due);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [choice, setChoice] = useState<MethodChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<string>();
  const [quote, setQuote] = useState<PayQuote | null>(null);
  const [feeOffer, setFeeOffer] = useState<CardFeeOffer | null>(null);
  const shownQuote = useRef<PayQuote | null>(null);
  const key = useRef(newKey());
  const fields = useRef<FieldsHandle>(null);
  const bankCheck = useBankCheck();
  const processor = useProcessor();
  const allow = { card: invoice.allowCard, bank: invoice.allowBank };
  const methodKind: PayMethodKind = (() => {
    if (!choice) return invoice.allowBank ? "bank" : "card";
    if (choice.mode === "new") return choice.value.kind;
    const saved = overview?.methods.find((item) => item.id === choice.id);
    return saved?.type === "bank" ? "bank" : "card";
  })();
  const payTotal = checkoutTotalCents({ invoiceCents: due, offer: feeOffer, quote, method: methodKind });

  async function refreshChangedInvoice() {
    const next = (await billingApi.invoice(invoice.id)).invoice;
    setDue(next.due);
    setQuote(null);
    shownQuote.current = null;
    onInvoiceChanged?.();
    if (choice?.mode === "saved") {
      const method = overview?.methods.find((item) => item.id === choice.id);
      if (method?.type === "card") await quoteChoice({ methodId: method.id, type: "card" }).catch(() => null);
    }
    setError("This invoice changed. The new total is shown. Check it and pay again.");
  }

  useEffect(() => {
    billingApi
      .overview()
      .then((o) => {
        setOverview(o);
        setChoice(initialChoice(o.methods, o.profile?.defaultMethodId, allow));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Billing couldn't be loaded."));
  }, []);

  useEffect(() => {
    if (!invoice.payToken || invoice.issuer !== "stable") return;
    api
      .get<{ cardFee?: unknown }>(`/api/pay/${encodeURIComponent(invoice.payToken)}`)
      .then((r) => {
        const offer = parseCardFeeOffer(r.cardFee);
        if (offer) setFeeOffer(offer);
      })
      .catch(() => undefined);
  }, [invoice.payToken, invoice.issuer]);

  async function quoteChoice(body: Record<string, unknown>) {
    if (invoice.issuer !== "stable") {
      setQuote(null);
      shownQuote.current = null;
      return null;
    }
    let next = await requestPayQuote(`/api/billing/invoices/${invoice.id}/quote`, body);
    if (!next && invoice.payToken) next = await requestPayQuote(`/api/pay/${encodeURIComponent(invoice.payToken)}/quote`, body);
    if (next) {
      setQuote(next);
      shownQuote.current = next;
      if (next.cardFeeCents > 0 && !feeOffer) {
        setFeeOffer({ percentBps: 290, fixedCents: 30, maxBps: 300, blockedStates: ["CT", "MA"], creditCardsOnly: true });
      }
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
    if (method.type !== "card") {
      setQuote(null);
      shownQuote.current = null;
      return;
    }
    let gone = false;
    setQuoting(true);
    void quoteChoice({ methodId: method.id, type: "card" }).catch(() => {
      if (!gone) {
        setQuote(null);
        shownQuote.current = null;
      }
    }).finally(() => {
      if (!gone) setQuoting(false);
    });
    return () => {
      gone = true;
    };
    // Quote when the saved method changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice, overview, invoice.id, invoice.payToken, invoice.issuer]);

  useEffect(() => {
    if (!choice || choice.mode !== "new" || processor.provider !== "test") return;
    if (choice.value.kind !== "card") {
      setQuote(null);
      shownQuote.current = null;
      return;
    }
    const ready = cardPayload(choice.value);
    if (!ready.payload) return;
    let gone = false;
    setQuoting(true);
    void quoteChoice({ paymentMethod: ready.payload.token, type: "card" }).catch(() => {
      if (!gone) {
        setQuote(null);
        shownQuote.current = null;
      }
    }).finally(() => {
      if (!gone) setQuoting(false);
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice, processor.provider, invoice.id]);

  async function quoteHostedCard() {
    if (processor.provider === "test" || !choice || choice.mode !== "new" || choice.value.kind !== "card") return;
    try {
      setQuoting(true);
      const collected = fields.current ? await fields.current.collect({ purpose: "pay" }) : { error: "The card form isn't ready yet." };
      if (!collected.payload) return;
      await quoteChoice({ paymentMethod: collected.payload.token, type: collected.payload.type });
    } catch {
      // Incomplete hosted fields stay unquoted until Pay.
    } finally {
      setQuoting(false);
    }
  }

  async function pay() {
    if (!choice || busy) return;
    setError("");
    setErrorField(undefined);
    const displayedTotal = payTotal;
    setBusy(true);
    try {
      const methodId = await methodIdFor(choice, fields);
      if (choice.mode === "new") setChoice({ mode: "saved", id: methodId });
      const saved = overview?.methods.find((item) => item.id === methodId);
      const type = saved?.type ?? (choice.mode === "new" ? choice.value.kind : "card");
      if (!subscriptionId) {
        const next = await quoteChoice({ methodId, type });
        if (type === "card" && !canChargeQuotedTotal(displayedTotal, next, due)) {
          setBusy(false);
          return;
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
      if (e instanceof ApiError && e.code === "invoice_changed") {
        try {
          await refreshChangedInvoice();
        } catch {
          setError("This invoice changed. The new total is shown. Check it and pay again.");
        }
      } else {
        setError(unknownOutcome(e) ? "We couldn't confirm the payment yet. Please don't pay again: check back in a minute." : e instanceof Error ? e.message : "The payment didn't go through.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal label={`Pay ${invoice.number ?? "bill"}`} onClose={busy ? () => undefined : onClose} className="modal-wide gx-layer bl-dialog">
      <DialogHead kicker={invoice.issuer === "stable" ? (invoice.stableName ?? "BILL") : "STAYBLZ"} title={`Pay ${money(payTotal)}`} onClose={busy ? undefined : onClose} />
      <form
        className="dlg bl-checkout"
        onSubmit={(e) => {
          e.preventDefault();
          void pay();
        }}
      >
        <TestModeNotice compact />
        {feeOffer && (
          <PayCheckoutSummary
            invoiceCents={due}
            offer={feeOffer}
            quote={quote}
            method={methodKind}
            allowBank={allow.bank}
            allowCard={allow.card}
            quoting={quoting}
          />
        )}
        {!overview || !choice ? (
          error ? null : <p role="status" className="bl-muted">Loading your cards…</p>
        ) : (
          <MethodPicker methods={overview.methods} defaultId={overview.profile?.defaultMethodId} choice={choice} onChange={setChoice} allowCard={allow.card} allowBank={allow.bank} disabled={busy} errorField={errorField} fieldsRef={fields} onCardComplete={() => void quoteHostedCard()} />
        )}
        {error && <p className="bl-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || quoting || !choice}>
            {busy ? "Paying…" : quoting ? "Checking total…" : `Pay ${money(payTotal)}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
