import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useConfirm } from "../../ui/Confirm";
import { dateText, money, newKey, unknownOutcome } from "../billingApi";
import { useLoad } from "../useLoad";
import { useStableBilling, type Merchant } from "./stableBillingApi";
import { payoutsReady } from "./connectReadiness";
import { testTag, useProcessor } from "../processor/processor";
import PayoutBreakdown from "./PayoutBreakdown";
import {
  breakdownFromBalance,
  breakdownFromPayment,
  calendarDateText,
  onlinePayments,
  paymentLeadAmount,
  paymentStatusLabel,
  payoutErrorMessage,
  payoutFailedNotice,
  payoutStatusLabel,
  processorUnknown,
  shortBankName,
  timingNote,
  type PayoutPayment,
  type PayoutRow,
  type PayoutsPage,
} from "./payouts";
import "./payouts.css";

const SHORT = 5;

/** The stable's Stayblz balance and payouts to its bank account (owner only). */
export default function StablePayouts({ role, hasPayoutBank, merchant }: { role: string; hasPayoutBank: boolean; merchant: Merchant | null }) {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const processor = useProcessor();
  const data = useLoad(async () => {
    const page = (await billing.payouts()) as PayoutsPage;
    if (Array.isArray(page.payments)) return page;
    try {
      const listed = await billing.payments();
      return { ...page, payments: listed.payments as PayoutPayment[] };
    } catch {
      return page;
    }
  }, [billing]);
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [openPayment, setOpenPayment] = useState<string | null>(null);
  const [openPayout, setOpenPayout] = useState<string | null>(null);
  const [showAllPayments, setShowAllPayments] = useState(false);
  const [showAllPayouts, setShowAllPayouts] = useState(false);
  const key = useRef(newKey());
  const b = data.data?.balance;
  const unknownBalance = processorUnknown(b);
  const canPayOut = hasPayoutBank && payoutsReady(merchant) && !unknownBalance;
  const showPayOut = role === "owner" && canPayOut && !!b && b.available >= 100;
  const expectedOn = calendarDateText(b?.availableOn);
  const payments = onlinePayments(data.data?.payments);
  const payouts = data.data?.payouts ?? [];
  const shownPayments = showAllPayments ? payments : payments.slice(0, SHORT);
  const shownPayouts = showAllPayouts ? payouts : payouts.slice(0, SHORT);
  const balanceBreak = b ? breakdownFromBalance(b) : null;
  const clientByPayment = new Map(payments.map((row) => [row.id, row.client]));

  async function payOut() {
    if (!b || unknownBalance) return;
    const ok = await confirm({
      title: `Pay out ${money(b.available)}?`,
      message: "It goes to your payout bank account and usually arrives in about two business days.",
      confirmLabel: "Pay out",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await billing.payout({ key: key.current });
      key.current = newKey();
      if (r.payout.status === "paid") {
        const arrives = calendarDateText(r.payout.arrives_on);
        setNotice(`${money(r.payout.amount_cents)} is on its way${arrives ? `, arriving about ${arrives}` : ""}${testTag(processor)}.`);
      } else if (r.payout.status === "failed") {
        setError(payoutFailedNotice(r.payout));
      } else {
        setNotice("The payout is in progress.");
      }
      void data.reload();
    } catch (e) {
      if (!unknownOutcome(e)) key.current = newKey();
      setError(payoutErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const setupAction =
    role !== "owner" ? (
      <span className="bl-muted">Only the stable's owner pays out.</span>
    ) : unknownBalance ? (
      <button type="button" className="btn btn-primary" onClick={() => void data.reload()}>
        Try again
      </button>
    ) : canPayOut ? null : processor.payoutBankInStayblz ? (
      <Link className="btn btn-primary" to="/workspace/billing/settings">
        Add a payout bank
      </Link>
    ) : merchant ? (
      <button
        type="button"
        className="btn btn-primary"
        disabled={linking}
        onClick={() => {
          setError("");
          setLinking(true);
          void billing
            .onboarding()
            .then(({ url }) => {
              if (url && /^https:\/\//.test(url)) return window.location.assign(url);
              window.location.assign("/workspace/billing/settings");
            })
            .catch((err: unknown) => setError(payoutErrorMessage(err)))
            .finally(() => setLinking(false));
        }}
      >
        {linking ? "Opening…" : `Finish setup with ${processor.label}`}
      </button>
    ) : (
      <Link className="btn btn-primary" to="/workspace/billing/settings">
        Set up payments
      </Link>
    );

  return (
    <>
      <section className="bl-payout-hero" aria-label="Balance">
        <div className="bl-stats">
          <div className="bl-stat bl-payout-available">
            <span>Available</span>
            <strong>{unknownBalance ? "—" : b ? money(b.available) : "…"}</strong>
            <small>{unknownBalance ? "Couldn't check right now" : "Ready to pay out"}</small>
            {showPayOut ? (
              <button type="button" className="btn btn-primary" onClick={payOut} disabled={busy}>
                {busy ? "Paying out…" : `Pay out ${money(b!.available)}`}
              </button>
            ) : null}
          </div>
          <div className="bl-stat">
            <span>On its way</span>
            <strong>{b ? money(b.pending) : "…"}</strong>
            <small>{expectedOn ? `Expected ${expectedOn}` : "Recent card payments"}</small>
          </div>
          <div className="bl-stat">
            <span>Paid out</span>
            <strong>{b ? money(b.paidOut) : "…"}</strong>
          </div>
        </div>
        {setupAction ? <div className="bl-payout-hero-action">{setupAction}</div> : null}
      </section>
      {b ? <p className="bl-payout-timing">{timingNote(b.firstPayoutWaiting)}</p> : null}
      {unknownBalance ? (
        <div className="bl-card gx-glass bl-payout-unknown" role="status">
          <p className="bl-muted">We couldn't check the barn's Stripe balance right now, so Available is not shown as $0. Try again in a minute.</p>
          <div className="bl-actions">
            <button type="button" className="btn btn-primary" onClick={() => void data.reload()}>
              Try again
            </button>
          </div>
        </div>
      ) : null}
      {notice && <p className="bl-ok" role="status">{notice}</p>}
      {(data.error || error) && (
        <div className="bl-payout-unknown">
          <p className="bl-error" role="alert">{data.error || error}</p>
          {data.error ? (
            <button type="button" className="btn btn-quiet" onClick={() => void data.reload()}>
              Try again
            </button>
          ) : null}
        </div>
      )}
      {b && b.available < 0 && <p className="bl-error">Your balance is below zero after refunds. New payments cover it first.</p>}
      <section className="bl-card gx-glass" aria-labelledby="sb-payouts-h">
        <div className="bl-card-head">
          <h2 id="sb-payouts-h">Payouts</h2>
        </div>
        {!data.data ? (
          !data.error && <p className="bl-muted" role="status">Loading…</p>
        ) : payouts.length === 0 ? (
          <p className="bl-muted">No payouts yet. Cash and checks you record never enter the Stayblz balance.</p>
        ) : (
          <>
            <ul className="bl-list">
              {shownPayouts.map((p) => (
                <PayoutItem
                  key={p.id}
                  payout={p}
                  clients={clientByPayment}
                  open={openPayout === p.id}
                  onToggle={() => setOpenPayout((id) => (id === p.id ? null : p.id))}
                />
              ))}
            </ul>
            {payouts.length > SHORT ? (
              <button type="button" className="btn btn-quiet bl-payout-more" onClick={() => setShowAllPayouts((v) => !v)}>
                {showAllPayouts ? "Show fewer payouts" : `Show all ${payouts.length} payouts`}
              </button>
            ) : null}
          </>
        )}
      </section>
      {data.data ? (
        <section className="bl-card gx-glass" aria-labelledby="sb-online-pays-h">
          <div className="bl-card-head">
            <h2 id="sb-online-pays-h">Recent online payments</h2>
          </div>
          {payments.length === 0 ? (
            <p className="bl-muted">No online payments yet. Cash and checks you record stay on the invoice.</p>
          ) : (
            <>
              <ul className="bl-list">
                {shownPayments.map((payment) => (
                  <PaymentItem
                    key={payment.id}
                    payment={payment}
                    open={openPayment === payment.id}
                    onToggle={() => setOpenPayment((id) => (id === payment.id ? null : payment.id))}
                  />
                ))}
              </ul>
              {payments.length > SHORT ? (
                <button type="button" className="btn btn-quiet bl-payout-more" onClick={() => setShowAllPayments((v) => !v)}>
                  {showAllPayments ? "Show fewer payments" : `Show all ${payments.length} payments`}
                </button>
              ) : null}
            </>
          )}
        </section>
      ) : null}
      {balanceBreak ? (
        <details className="bl-card gx-glass bl-payout-alltime">
          <summary id="sb-payout-break-h">
            All-time totals
            <Chevron open={false} />
          </summary>
          <p className="bl-muted">These are all-time totals. Each invoice stays paid in full. Card fees a client pays are added on top, and the processing fee comes out before you are paid.</p>
          <PayoutBreakdown breakdown={balanceBreak} />
        </details>
      ) : null}
    </>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <span className={`bl-payout-chevron${open ? " is-open" : ""}`} aria-hidden="true">
      ▾
    </span>
  );
}

function PayoutItem({
  payout,
  clients,
  open,
  onToggle,
}: {
  payout: PayoutRow;
  clients: Map<string, string | undefined>;
  open: boolean;
  onToggle: () => void;
}) {
  const canOpen = payout.coveredKnown === true && (payout.payments?.length ?? 0) > 0;
  const failed = payout.status === "failed";
  const net = payout.netDeposit ?? payout.amount;
  const breakdown = payout.breakdown ?? null;
  const bank = payout.destination.bankName ? shortBankName(payout.destination.bankName) : "Bank";
  const listed = (payout.payments ?? []).reduce((sum, row) => sum + (row.breakdown?.invoiceAmount ?? row.amount), 0);
  const hideInvoice = !!breakdown && listed === breakdown.invoiceAmount;
  const head = (
    <>
      <span className="bl-list-main">
        <strong>
          {dateText(payout.createdAt)} · {bank} •••• {payout.destination.last4 ?? "----"}
        </strong>
        <small className={failed ? "bl-payout-fail" : undefined}>{payoutStatusLabel(payout)}</small>
      </span>
      <span className="bl-payout-side">
        <span className="bl-amount">{money(payout.amount)}</span>
        {canOpen ? <Chevron open={open} /> : null}
      </span>
    </>
  );
  return (
    <li>
      <div className="bl-payout-row">
        {canOpen ? (
          <button type="button" className="bl-payout-toggle" aria-expanded={open} onClick={onToggle}>
            {head}
          </button>
        ) : (
          <div className="bl-payout-toggle">{head}</div>
        )}
        {open && canOpen ? (
          <div className="bl-payout-covered">
            <h3>Payments in this deposit</h3>
            <ul className="bl-payout-covered-list">
              {(payout.payments ?? []).map((row) => {
                const client = clients.get(row.paymentId);
                const invoice = row.breakdown?.invoiceAmount;
                return (
                  <li key={row.paymentId}>
                    <span>
                      {row.invoiceNumber ?? "Invoice"}
                      {client ? ` · ${client}` : ""}
                    </span>
                    <strong>{money(invoice ?? row.amount)}</strong>
                  </li>
                );
              })}
            </ul>
            {breakdown ? (
              <PayoutBreakdown breakdown={breakdown} barnGets={net} barnGetsLabel="Deposit" hideInvoice={hideInvoice} />
            ) : (
              <p className="bl-payout-deposit">
                Deposit <strong>{money(net)}</strong>
              </p>
            )}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function PaymentItem({ payment, open, onToggle }: { payment: PayoutPayment; open: boolean; onToggle: () => void }) {
  const breakdown = breakdownFromPayment(payment);
  const title = [payment.invoiceNumber, payment.client].filter(Boolean).join(" · ") || "Online payment";
  const lead = paymentLeadAmount(payment);
  return (
    <li>
      <div className="bl-payout-row">
        <button type="button" className="bl-payout-toggle" aria-expanded={open} onClick={onToggle}>
          <span className="bl-list-main">
            <strong>
              {payment.createdAt ? `${dateText(payment.createdAt)} · ` : ""}
              {title}
            </strong>
            <small>{paymentStatusLabel(payment.payoutStatus, payment.availableOn)}</small>
          </span>
          <span className="bl-payout-side">
            <span className="bl-amount">{money(lead)}</span>
            <Chevron open={open} />
          </span>
        </button>
        {open && breakdown ? <PayoutBreakdown breakdown={breakdown} compact /> : null}
        {open && !breakdown ? <p className="bl-muted">The invoice stays paid at {money(lead)}.</p> : null}
      </div>
    </li>
  );
}
