import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import PublicHeader from "../components/PublicHeader";
import InvoiceView from "../components/billing/InvoiceView";
import CardFields, { emptyCard, type CardValue, type FieldsHandle } from "../components/billing/CardFields";
import PrintInvoice from "../components/billing/PrintInvoice";
import MethodPicker, { FieldsError, initialChoice, type MethodChoice } from "../components/billing/MethodPicker";
import { useBankCheck, type PaymentAction } from "../components/billing/processor/bankCheck";
import { rememberProcessor, takesBanks, testTag, useProcessor } from "../components/billing/processor/processor";
import TestModeNotice from "../components/billing/TestModeNotice";
import { billingApi, dateText, money, newKey, unknownOutcome, type Invoice, type Overview, type Payment } from "../components/billing/billingApi";
import PayCheckoutSummary, { checkoutTotalCents, type PayMethodKind } from "../components/billing/PayCheckoutSummary";
import { canChargeQuotedTotal, feeAcceptance, parseCardFeeOffer, requestPayQuote, type CardFeeOffer, type PayQuote } from "../components/billing/cardFeeQuote";
import type { CardPayload } from "../components/billing/processor/hosted";
import { cardPayload } from "../components/billing/TestCardFields";
import { OWNER_INVITE_LINK, paidOwnerInvite, unpaidOwnerInvite } from "./payOwnerInvite";
import { useFeatures } from "../features/flags";
import "./landing.css";
import "./pay-link.css";
import "../components/billing/billing.css";
// Signed-out pay links do not load the app shell, so pull in the glass tokens.
import "../components/layout-glass.css";
import "../components/public-glass.css";

const INVOICE_CHANGED_PAY = "This invoice changed. The new total is shown. Check it and pay again.";

/**
 * A stable's pay link (/pay/<token>): anyone with the link can see and pay that one bill, no account needed.
 * Signed in, saved cards can be used too. Inside the app when signed in, a public page otherwise.
 */
export default function PayLink({ standalone = false }: { standalone?: boolean }) {
  const { token = "" } = useParams();
  const { user, loading, restoring } = useAuth();
  const redesigned = useFeatures().smsSelfServeNumbers;
  const [guestAch, setGuestAch] = useState(false);
  const [guestBankName, setGuestBankName] = useState("");
  const [guestBankEmail, setGuestBankEmail] = useState("");
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [choice, setChoice] = useState<MethodChoice | null>(null);
  const [card, setCard] = useState<CardValue>(emptyCard("bank"));
  const methodTouched = useRef(false);
  const [busy, setBusy] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState("");
  const [field, setField] = useState<string>();
  const [result, setResult] = useState<Payment | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [online, setOnline] = useState(true);
  const [feeOffer, setFeeOffer] = useState<CardFeeOffer | null>(null);
  const [quote, setQuote] = useState<PayQuote | null>(null);
  const shownQuote = useRef<PayQuote | null>(null);
  const key = useRef(newKey());
  const fields = useRef<FieldsHandle>(null);
  const bankCheck = useBankCheck();
  const processor = useProcessor();
  const feeOffered = !!feeOffer;
  // Guests cannot start Stripe bank setup: POST /api/billing/methods/setup needs a signed-in account,
  // and public pay links have no guest bank endpoint yet. The test processor can still take a bank here.
  const guestBank = processor.provider === "test" || guestAch;
  const offerBank = invoice ? invoice.allowBank && (!!user || guestBank) : false;
  const guestCardOnly = !user && !!invoice && invoice.allowCard && invoice.allowBank && !guestBank;
  const guestBankOnly = !user && !!invoice && !invoice.allowCard && invoice.allowBank && !guestBank;
  const methodKind: PayMethodKind = (() => {
    if (user && choice?.mode === "saved") {
      const saved = overview?.methods.find((item) => item.id === choice.id);
      return saved?.type === "bank" ? "bank" : "card";
    }
    if (user && choice?.mode === "new") return choice.value.kind;
    return card.kind;
  })();
  const guestStripeBank = !user && processor.provider === "stripe" && guestAch && methodKind === "bank" && offerBank;
  const payTotal = invoice ? checkoutTotalCents({ invoiceCents: invoice.due, offer: feeOffer, quote, method: methodKind }) : 0;
  const paid = !!invoice && (invoice.status === "paid" || result?.status === "succeeded");
  // Signed-in members already have an account. Wait for the session check so the invite does not flash.
  const showOwnerInvite = !user && !loading && !restoring && !!invoice;

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ invoice: Invoice; canPayOnline?: boolean; processor?: unknown; cardFee?: unknown; guestAch?: boolean }>(`/api/pay/${encodeURIComponent(token)}`);
      if (!r.invoice) {
        setMissing(true);
        setInvoice(null);
        return;
      }
      rememberProcessor(r.processor);
      setGuestAch(r.guestAch === true);
      setOnline(r.canPayOnline !== false);
      setFeeOffer(parseCardFeeOffer(r.cardFee));
      setQuote(null);
      shownQuote.current = null;
      setInvoice(r.invoice);
      setGuestBankName((current) => current || r.invoice.billTo?.name || "");
      setGuestBankEmail((current) => current || r.invoice.billTo?.email || "");
      setMissing(false);
      setLoadError("");
      setCard((c) => {
        if (methodTouched.current) {
          if (c.kind === "bank" && !r.invoice.allowBank && r.invoice.allowCard) return { ...c, kind: "card" };
          if (c.kind === "card" && !r.invoice.allowCard && r.invoice.allowBank) return { ...c, kind: "bank" };
          return c;
        }
        const provider =
          r.processor && typeof r.processor === "object" && "provider" in r.processor ? String((r.processor as { provider?: string }).provider ?? "") : "test";
        const bankOk = r.invoice.allowBank && (!!user || provider === "test" || provider === "" || r.guestAch === true);
        if (bankOk) return { ...c, kind: "bank" };
        return { ...c, kind: r.invoice.allowCard ? "card" : "bank" };
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setMissing(true);
      else setLoadError(e instanceof Error ? e.message : "This bill couldn't be loaded.");
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const barn = invoice?.from?.name ?? invoice?.stableName;
    document.title = redesigned
      ? barn && invoice?.number
        ? `${barn} invoice ${invoice.number}`
        : barn
          ? `Invoice from ${barn}`
          : "Pay a bill · Stayblz"
      : barn
        ? `Invoice from ${barn}`
        : "Pay a bill · Stayblz";
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", "noindex, nofollow");
    return () => {
      document.title = "Stayblz";
    };
  }, [invoice, redesigned]);
  useEffect(() => {
    if (!user || !invoice) return;
    billingApi
      .overview()
      .then((o) => {
        setOverview(o);
        setChoice(initialChoice(o.methods, o.profile?.defaultMethodId, { card: invoice.allowCard, bank: invoice.allowBank }));
      })
      .catch(() => setOverview(null));
    // Only once the bill is known (which methods it accepts).
  }, [user, invoice?.id]);

  // Quote a saved card as soon as it is selected so the Pay button already shows the exact total.
  useEffect(() => {
    if (!feeOffered || !user || choice?.mode !== "saved") return;
    const method = overview?.methods.find((item) => item.id === choice.id);
    if (!method || method.type !== "card") {
      clearQuote();
      return;
    }
    let gone = false;
    setQuoting(true);
    void quotePayment({ methodId: method.id, type: "card" }).then((next) => {
      if (!gone) void showQuote(next);
    }).catch(() => {
      if (!gone) clearQuote();
    }).finally(() => {
      if (!gone) setQuoting(false);
    });
    return () => {
      gone = true;
    };
    // quotePayment closes over token and feeOffered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feeOffered, user, choice, overview, token, invoice?.due]);

  // Test card fields can quote as soon as the typed card is complete. Hosted fields quote when Stripe says the card is complete.
  useEffect(() => {
    if (!feeOffered || (user && choice?.mode === "saved")) return;
    const value = user && choice?.mode === "new" ? choice.value : card;
    if (value.kind !== "card") {
      clearQuote();
      return;
    }
    if (processor.provider !== "test") return;
    const ready = cardPayload(value);
    if (!ready.payload) return;
    let gone = false;
    setQuoting(true);
    void quotePayment({ paymentMethod: ready.payload.token, type: ready.payload.type }).then((next) => {
      if (!gone) void showQuote(next);
    }).catch(() => {
      if (!gone) clearQuote();
    }).finally(() => {
      if (!gone) setQuoting(false);
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feeOffered, user, choice, card, token, processor.provider, invoice?.due]);

  function clearQuote() {
    setQuote(null);
    shownQuote.current = null;
  }

  /** Ask the server for this card's fee. A missing route or a quote with no fee leaves payment as it was. */
  async function quotePayment(body: Record<string, unknown>): Promise<PayQuote | null> {
    if (!feeOffered) return null;
    return requestPayQuote(`/api/pay/${encodeURIComponent(token)}/quote`, body);
  }

  async function showQuote(next: PayQuote | null) {
    if (next) {
      setQuote(next);
      shownQuote.current = next;
      return next;
    }
    clearQuote();
    return next;
  }

  async function quoteHostedCard() {
    if (!feeOffered || processor.provider === "test" || methodKind !== "card") return;
    try {
      setQuoting(true);
      const payload = await collectPayload("pay");
      const next = await quotePayment({ paymentMethod: payload.token, type: payload.type });
      await showQuote(next);
    } catch {
      // Incomplete hosted fields stay unquoted until Pay.
    } finally {
      setQuoting(false);
    }
  }

  async function collectPayload(purpose: "pay" | "save"): Promise<CardPayload> {
    const r = fields.current
      ? await fields.current.collect(purpose === "save" ? { purpose: "save", startSetup: (type) => billingApi.startSetup(type) } : { purpose: "pay" })
      : { error: "The card form isn't ready yet. Try again in a moment." };
    if (!r.payload) throw new FieldsError(r.error ?? "Check the details.", r.field);
    return r.payload;
  }

  function pickMethod(next: PayMethodKind) {
    methodTouched.current = true;
    clearQuote();
    if (user && choice) {
      if (next === "bank") {
        const bank = overview?.methods.find((item) => item.type === "bank");
        setChoice(bank ? { mode: "saved", id: bank.id } : { mode: "new", value: emptyCard("bank") });
      } else {
        const savedCard = overview?.methods.find((item) => item.type === "card");
        setChoice(savedCard ? { mode: "saved", id: savedCard.id } : { mode: "new", value: emptyCard("card") });
      }
      return;
    }
    setCard((c) => ({ ...c, kind: next }));
  }

  async function pay() {
    if (busy || !invoice) return;
    setError("");
    setField(undefined);
    setWaiting(false);
    let body: Record<string, unknown> | null = null;
    const displayedTotal = payTotal;
    setBusy(true);
    try {
      let payload: CardPayload | null = null;
      if (guestStripeBank) {
        const started = await api.post<{ payment: Payment; invoice: Invoice | null; paid: boolean; action?: PaymentAction }>(
          `/api/pay/${encodeURIComponent(token)}/bank`,
          { key: key.current },
        );
        if (!started.action?.clientSecret) throw new FieldsError("Bank pay isn't ready for this bill. Try again.");
        const { collectGuestBankPayment } = await import("../components/billing/processor/StripeFields");
        const collected = await collectGuestBankPayment(processor, started.action.clientSecret, guestBankName || invoice.billTo?.name || "", guestBankEmail || invoice.billTo?.email || "");
        if (collected.error) throw new FieldsError(collected.error);
        const checked = await api.post<{ payment: Payment; invoice: Invoice | null; paid: boolean; action?: PaymentAction }>(
          `/api/pay/${encodeURIComponent(token)}/payments/${started.action.paymentId}/check`,
          {},
        );
        setResult(checked.payment);
        if (checked.invoice) setInvoice(checked.invoice);
        return;
      }
      if (user && choice?.mode === "saved") {
        body = { methodId: choice.id, key: key.current };
        const method = overview?.methods.find((item) => item.id === choice.id);
        if (method?.type === "card") {
          const next = await quotePayment({ methodId: choice.id, type: "card" });
          await showQuote(next);
          if (!canChargeQuotedTotal(displayedTotal, next, invoice.due)) return;
        } else {
          clearQuote();
        }
      } else if (user && choice) {
        payload = await collectPayload("save");
      } else {
        // Used once for this bill, not saved (no account needed).
        payload = await collectPayload("pay");
      }
      if (payload) {
        const next = await quotePayment({ paymentMethod: payload.token, type: payload.type });
        await showQuote(next);
        if (payload.type === "card" && !canChargeQuotedTotal(displayedTotal, next, invoice.due)) return;
        if (payload.type !== "card") clearQuote();
      }
      if (user && choice && payload) {
        const { method } = await billingApi.addMethod({ ...payload });
        setChoice({ mode: "saved", id: method.id });
        body = { methodId: method.id, key: key.current };
      } else if (payload) {
        body = { type: payload.type, token: payload.token, key: key.current };
      }
      if (!body) throw new FieldsError("Choose a card or bank account.");
      Object.assign(body, feeAcceptance(shownQuote.current));
      type Answer = { payment: Payment; invoice: Invoice | null; paid: boolean; action?: PaymentAction };
      const base = `/api/pay/${encodeURIComponent(token)}`;
      let r = await api.post<Answer>(`${base}/pay`, body);
      // The bank wants a check first (3-D Secure): finish it, then see how the payment ended (this link's payment only).
      if (r.action) {
        const action = r.action;
        r = await bankCheck(action, (testAction) => api.post<Answer>(`${base}/payments/${action.paymentId}/check`, testAction ? { testAction } : {}));
        if (r.action) setWaiting(true);
      }
      setResult(r.payment);
      if (r.invoice) setInvoice(r.invoice);
    } catch (e) {
      if (e instanceof FieldsError) setField(e.field);
      if (!unknownOutcome(e)) key.current = newKey();
      if (e instanceof ApiError && e.code === "invoice_changed") {
        await load();
        setError(INVOICE_CHANGED_PAY);
        return;
      } else {
        setError(unknownOutcome(e) ? "We couldn't confirm the payment yet. Please don't pay again: reload this page in a minute." : e instanceof Error ? e.message : "The payment didn't go through.");
        if (e instanceof ApiError && e.status === 402) void load();
      }
    } finally {
      setBusy(false);
    }
  }

  const barnName = invoice?.from?.name ?? invoice?.stableName ?? "Your barn";
  const barnMark = barnName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "S";
  const payAside = invoice ? (
<aside className="bl-pay-box gx-glass bl-no-print" aria-label="Payment">
  {paid ? (
    <div className="bl-done" role="status">
      <span className="bl-done-mark" aria-hidden="true">✓</span>
      <p>
        <strong>Paid. Thank you.</strong>
        <br />
        {result ? `${money(result.amount)} was paid${testTag(processor)}.` : "This bill is paid."} Keep this page as your receipt, or print it.
      </p>
      {user ? <Link className="btn btn-quiet" to="/billing">Go to Billing</Link> : null}
      {showOwnerInvite ? (
        <p className="bl-pay-invite bl-no-print">
          {paidOwnerInvite()}{" "}
          <Link to="/signup">{OWNER_INVITE_LINK}</Link>
        </p>
      ) : null}
    </div>
  ) : waiting || (result?.status === "pending" && result.needsAction) ? (
    <div className="bl-done" role="status">
      <span className="bl-done-mark" aria-hidden="true">…</span>
      <p>We're waiting for your bank to confirm the payment. Reload this page in a few minutes to see it marked paid. Please don't pay again in the meantime.</p>
    </div>
  ) : result?.status === "processing" || invoice.inFlight ? (
    <div className="bl-done" role="status">
      <span className="bl-done-mark" aria-hidden="true">…</span>
      <p>Your bank payment is on its way. The bill is marked paid when it clears (a few days{processor.live ? "" : "; minutes in test mode"}).</p>
    </div>
  ) : !online ? (
    <div className="bl-done" role="status">
      <span className="bl-done-mark" aria-hidden="true">!</span>
      <p>
        <strong>{invoice.from?.name ?? invoice.stableName ?? "This stable"} can't take card or bank payments through Stayblz right now.</strong>
        <br />
        Pay them another way (cash or cheque), or try this link again later.
      </p>
    </div>
  ) : guestBankOnly ? (
    <div className="bl-done" role="status">
      <span className="bl-done-mark" aria-hidden="true">!</span>
      <p>
        <strong>This bill takes bank payments only, and those can't be made online yet.</strong>
        <br />
        Contact the stable to pay another way, or sign in to use a saved bank account.
      </p>
    </div>
  ) : (
    <form
      className="bl-checkout"
      onSubmit={(e) => {
        e.preventDefault();
        void pay();
      }}
    >
      {feeOffer ? (
        <PayCheckoutSummary
          invoiceCents={invoice.due}
          dueOn={invoice.dueOn ? `Due ${dateText(invoice.dueOn)}` : ""}
          offer={feeOffer}
          quote={quote}
          method={methodKind}
          allowBank={offerBank}
          allowCard={invoice.allowCard}
          quoting={quoting}
          onPick={pickMethod}
        />
      ) : (
        <div className="bl-summary bl-pay-amount">
          <div>
            <strong>Amount due</strong>
            <small>{invoice.dueOn ? `Due ${dateText(invoice.dueOn)}` : ""}</small>
          </div>
          <div className="bl-summary-price">
            <strong>{money(invoice.due)}</strong>
          </div>
        </div>
      )}
      {user && overview && choice ? (
        <MethodPicker
          methods={overview.methods}
          defaultId={overview.profile?.defaultMethodId}
          choice={choice}
          onChange={(next) => {
            clearQuote();
            setChoice(next);
          }}
          allowCard={invoice.allowCard}
          allowBank={invoice.allowBank}
          disabled={busy}
          errorField={field}
          fieldsRef={fields}
          onCardComplete={() => void quoteHostedCard()}
        />
      ) : (
        <>
          {processor.provider === "stripe" && offerBank && invoice.allowCard ? (
            <div className="bl-seg bl-pay-methods" role="radiogroup" aria-label="Pay with">
              <button
                type="button"
                role="radio"
                aria-checked={card.kind === "bank"}
                aria-label="Bank account (ACH)"
                className={card.kind === "bank" ? "is-on" : ""}
                onClick={() => pickMethod("bank")}
                disabled={busy}
              >
                Bank account (ACH)
                <small className="bl-seg-note">Lowest fee</small>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={card.kind === "card"}
                aria-label="Card"
                className={card.kind === "card" ? "is-on" : ""}
                onClick={() => pickMethod("card")}
                disabled={busy}
              >
                Card
              </button>
            </div>
          ) : null}
          {guestStripeBank ? (
            <div className="bl-card-fields bl-bank-setup">
              <p className="bl-hint">Connect a US bank account for ACH. Stripe confirms the account. Stayblz stores the bank name and last 4 digits only.</p>
              <label className="bl-field">
                <span>Name on the account</span>
                <input autoComplete="name" value={guestBankName} maxLength={120} disabled={busy} onChange={(e) => setGuestBankName(e.target.value)} />
              </label>
              <label className="bl-field">
                <span>Email</span>
                <input type="email" autoComplete="email" value={guestBankEmail} maxLength={120} disabled={busy} onChange={(e) => setGuestBankEmail(e.target.value)} />
              </label>
            </div>
          ) : (
            <CardFields
              ref={fields}
              purpose="pay"
              value={card}
              onChange={(next) => {
                methodTouched.current = true;
                clearQuote();
                setCard(next);
              }}
              allowCard={invoice.allowCard}
              allowBank={processor.provider === "stripe" ? false : offerBank}
              errorField={field}
              disabled={busy}
              onCardComplete={() => void quoteHostedCard()}
            />
          )}
        </>
      )}
      {error && <p className="bl-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy || quoting}>
        {busy ? "Paying…" : quoting ? "Checking total…" : `Pay ${money(payTotal)}`}
      </button>
      <p className="bl-hint">
        {offerBank && takesBanks(processor) ? "Bank transfers cost the stable less. " : ""}The stable never sees your card number.
        {guestCardOnly ? " Bank payments on this link need a Stayblz account." : ""}
        {!user && " No Stayblz account needed."}
      </p>
    </form>
  )}
</aside>
  ) : null;
  const loadState = missing ? (
    <div className="bl-card gx-glass bl-empty" role="alert">
      <strong>This pay link isn't active</strong>
      The bill was paid, cancelled or replaced by a new link. Ask whoever sent it for a new one.
    </div>
  ) : !invoice ? (
    loadError ? (
      <div className="bl-card gx-glass" role="alert">
        <p className="bl-error">{loadError}</p>
        <button type="button" className="btn btn-primary" onClick={() => void load()}>
          Try again
        </button>
      </div>
    ) : (
      <p className="bl-muted" role="status">Loading the bill…</p>
    )
  ) : null;
  const invite = showOwnerInvite && !paid ? (
    <p className="bl-pay-invite bl-no-print">
      {unpaidOwnerInvite()}{" "}
      <Link to="/signup">{OWNER_INVITE_LINK}</Link>
    </p>
  ) : null;
  const sheetBody = (
    <div className={`bl-pay-page pay-sheet${paid ? " is-paid" : ""}`}>
      {invoice ? (
        <header className="pay-sheet-card gx-glass pay-sheet-head">
          <div className="pay-sheet-brand">
            <span className="pay-sheet-mark" aria-hidden="true">{barnMark}</span>
            <div>
              <h1>{barnName}</h1>
              <p>{invoice.number ?? "Invoice"}</p>
            </div>
          </div>
          <span className={`pay-sheet-chip${paid ? " is-paid" : ""}`}>{paid ? "Paid" : "Due"}</span>
        </header>
      ) : (
        <header className="bl-head bl-pay-head">
          <div>
            <h1>Pay a bill</h1>
          </div>
        </header>
      )}
      <TestModeNotice />
      {loadState ?? (
        <div className="bl-pay-grid">
          <section className="pay-sheet-card gx-glass" aria-labelledby="pay-due-h">
            <div className="pay-sheet-due">
              <span id="pay-due-h">{paid ? "Amount paid" : "Amount due"}</span>
              <strong>{money(paid ? invoice!.total : invoice!.due)}</strong>
              {invoice!.dueOn && !paid ? <span>Due {dateText(invoice!.dueOn)}</span> : null}
            </div>
            <ul className="pay-sheet-lines">
              {(invoice!.lines ?? []).map((line) => (
                <li key={line.id}>
                  <div>
                    <strong>{line.description}</strong>
                    <small>
                      {line.quantity} × {money(line.unit)}
                      {line.horseName ? ` · ${line.horseName}` : ""}
                    </small>
                  </div>
                  <span className="num">{money(line.amount)}</span>
                </li>
              ))}
            </ul>
            <PrintInvoice invoice={invoice!} />
          </section>
          {payAside}
        </div>
      )}
      {invite}
      <p className="pay-sheet-foot">Powered by Stayblz</p>
    </div>
  );
  const classicBody = (
    <div className="bl-pay-page">
      <header className="bl-head bl-pay-head">
        <div>
          <span className="bl-kicker">PAY A BILL</span>
          <h1>{invoice ? `${invoice.from?.name ?? invoice.stableName ?? "Your stable"}` : "Pay a bill"}</h1>
          {invoice && <p>{invoice.number} · secure payment through Stayblz</p>}
        </div>
      </header>
      <TestModeNotice />
      {loadState ?? (
        <div className="bl-pay-grid">
          <InvoiceView invoice={invoice!} actions={<PrintInvoice invoice={invoice!} />} />
          {payAside}
        </div>
      )}
      {invite}
    </div>
  );
  const body = redesigned ? sheetBody : classicBody;

  if (!standalone) return body;
  return (
    <div className="landing gx-layer gx-public">
      <PublicHeader compact />
      <main id="pay-main">{body}</main>
    </div>
  );
}
