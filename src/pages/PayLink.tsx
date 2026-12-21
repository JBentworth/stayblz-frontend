import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import PublicHeader from "../components/PublicHeader";
import InvoiceView from "../components/billing/InvoiceView";
import CardFields, { emptyCard, type CardValue, type FieldsHandle } from "../components/billing/CardFields";
import PrintInvoice from "../components/billing/PrintInvoice";
import MethodPicker, { FieldsError, choiceAfter, initialChoice, methodIdFor, type MethodChoice } from "../components/billing/MethodPicker";
import { useBankCheck, type PaymentAction } from "../components/billing/processor/bankCheck";
import { rememberProcessor, takesBanks, testTag, useProcessor } from "../components/billing/processor/processor";
import TestModeNotice from "../components/billing/TestModeNotice";
import { billingApi, dateText, money, newKey, refusedByBilling, unknownOutcome, type Invoice, type Overview, type Payment } from "../components/billing/billingApi";
import "./landing.css";
import "../components/billing/billing.css";

/**
 * A stable's pay link (/pay/<token>): anyone with the link can see and pay that one bill, no account needed.
 * Signed in, saved cards can be used too. Inside the app when signed in, a public page otherwise.
 */
export default function PayLink({ standalone = false }: { standalone?: boolean }) {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [choice, setChoice] = useState<MethodChoice | null>(null);
  const [card, setCard] = useState<CardValue>(emptyCard());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [field, setField] = useState<string>();
  const [result, setResult] = useState<Payment | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [online, setOnline] = useState({ open: true, paused: false });
  const key = useRef(newKey());
  const fields = useRef<FieldsHandle>(null);
  const bankCheck = useBankCheck();
  const processor = useProcessor();

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ invoice: Invoice; canPayOnline?: boolean; paymentsPaused?: boolean; processor?: unknown }>(`/api/pay/${encodeURIComponent(token)}`);
      if (!r.invoice) {
        setMissing(true);
        setInvoice(null);
        return;
      }
      rememberProcessor(r.processor);
      setOnline({ open: r.canPayOnline !== false, paused: r.paymentsPaused === true });
      setInvoice(r.invoice);
      setMissing(false);
      setLoadError("");
      setCard((c) => (r.invoice.allowCard ? c : { ...c, kind: "bank" }));
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setMissing(true);
      else setLoadError(e instanceof Error ? e.message : "This bill couldn't be loaded.");
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);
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

  /** After a refusal: the bill, and the saved cards that can still pay (a bank account that bounced can't). */
  async function refresh() {
    void load();
    if (!user || !invoice) return;
    const o = await billingApi.overview().catch(() => null);
    if (!o) return;
    setOverview(o);
    setChoice((c) => (c ? choiceAfter(c, o.methods, { card: invoice.allowCard, bank: invoice.allowBank }) : c));
  }

  async function pay() {
    if (busy || !invoice) return;
    setError("");
    setField(undefined);
    setWaiting(false);
    let body: Record<string, unknown>;
    const base = `/api/pay/${encodeURIComponent(token)}`;
    setBusy(true);
    try {
      if (user && choice) {
        const methodId = await methodIdFor(choice, fields);
        if (choice.mode === "new") setChoice({ mode: "saved", id: methodId });
        body = { methodId, key: key.current };
      } else {
        // Used once for this bill, not saved (no account needed).
        if (!fields.current) throw new FieldsError("The card form isn't ready yet. Try again in a moment.");
        // By bank: the API opens the processor's bank window for this bill (the authorization is emailed to the holder).
        const r = await fields.current.collect({ purpose: "pay", startSetup: (_type, holder) => api.post<{ clientSecret: string | null }>(`${base}/bank`, holder ?? {}) });
        if (!r.payload) throw new FieldsError(r.error ?? "Check the details.", r.field);
        body = { type: r.payload.type, token: r.payload.token, key: key.current, ...(r.email ? { email: r.email } : {}) };
      }
      type Answer = { payment: Payment; invoice: Invoice | null; paid: boolean; action?: PaymentAction };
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
      setError(unknownOutcome(e) ? "We couldn't confirm the payment yet. Please don't pay again: reload this page in a minute." : e instanceof Error ? e.message : "The payment didn't go through.");
      if (refusedByBilling(e)) void refresh();
    } finally {
      setBusy(false);
    }
  }

  const body = (
    <div className="bl-pay-page">
      <header className="bl-head">
        <div>
          <span className="bl-kicker">PAY A BILL</span>
          <h1>{invoice ? `${invoice.from?.name ?? invoice.stableName ?? "Your stable"}` : "Pay a bill"}</h1>
          {invoice && <p>{invoice.number} · secure payment through Stayblz</p>}
        </div>
      </header>
      <TestModeNotice />
      {missing ? (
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
      ) : (
        <div className="bl-pay-grid">
          <InvoiceView invoice={invoice} actions={<PrintInvoice invoice={invoice} />} />
          <aside className="bl-pay-box gx-glass bl-no-print" aria-label="Payment">
            {invoice.status === "paid" || result?.status === "succeeded" ? (
              <div className="bl-done" role="status">
                <span className="bl-done-mark" aria-hidden="true">✓</span>
                <p>
                  <strong>Paid. Thank you.</strong>
                  <br />
                  {result ? `${money(result.amount)} was paid${testTag(processor)}.` : "This bill is paid."} Keep this page as your receipt, or print it.
                </p>
                {user ? <Link className="btn btn-quiet" to="/billing">Go to Billing</Link> : <Link className="btn btn-quiet" to="/signup">Create a free Stayblz account</Link>}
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
            ) : !online.open ? (
              <div className="bl-done" role="status">
                <span className="bl-done-mark" aria-hidden="true">!</span>
                {online.paused ? (
                  <p>
                    <strong>Card and bank payments are paused right now.</strong>
                    <br />
                    Nothing is wrong with this bill. Try this link again later, or ask {invoice.from?.name ?? invoice.stableName ?? "the stable"} how else you can pay.
                  </p>
                ) : (
                  <p>
                    <strong>{invoice.from?.name ?? invoice.stableName ?? "This stable"} can't take card or bank payments through Stayblz right now.</strong>
                    <br />
                    Pay them another way (cash or cheque), or try this link again later.
                  </p>
                )}
              </div>
            ) : (
              <form
                className="bl-checkout"
                onSubmit={(e) => {
                  e.preventDefault();
                  void pay();
                }}
              >
                <div className="bl-summary">
                  <div>
                    <strong>Amount due</strong>
                    <small>{invoice.dueOn ? `Due ${dateText(invoice.dueOn)}` : ""}</small>
                  </div>
                  <div className="bl-summary-price">
                    <strong>{money(invoice.due)}</strong>
                  </div>
                </div>
                {user && overview && choice ? (
                  <MethodPicker methods={overview.methods} defaultId={overview.profile?.defaultMethodId} choice={choice} onChange={setChoice} allowCard={invoice.allowCard} allowBank={invoice.allowBank} disabled={busy} errorField={field} fieldsRef={fields} />
                ) : (
                  <CardFields ref={fields} purpose="pay" askEmail value={card} onChange={setCard} allowCard={invoice.allowCard} allowBank={invoice.allowBank} errorField={field} disabled={busy} />
                )}
                {error && <p className="bl-error" role="alert">{error}</p>}
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "Paying…" : `Pay ${money(invoice.due)}`}
                </button>
                <p className="bl-hint">
                  {invoice.allowBank && takesBanks(processor) ? "Bank transfers cost the stable less. " : ""}The stable never sees your card{invoice.allowBank && takesBanks(processor) ? " or bank account" : ""} number.
                  {!user && " No Stayblz account needed."}
                </p>
              </form>
            )}
          </aside>
        </div>
      )}
    </div>
  );

  if (!standalone) return body;
  return (
    <div className="landing gx-layer gx-public">
      <PublicHeader />
      <main id="pay-main">{body}</main>
    </div>
  );
}
