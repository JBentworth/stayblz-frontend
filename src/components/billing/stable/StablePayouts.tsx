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
  paymentStatusLabel,
  payoutErrorMessage,
  payoutFailedNotice,
  payoutStatusLabel,
  processorUnknown,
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
  const expectedOn = calendarDateText(b?.availableOn);
  const payments = onlinePayments(data.data?.payments);
  const payouts = data.data?.payouts ?? [];
  const shownPayments = showAllPayments ? payments : payments.slice(0, SHORT);
  const shownPayouts = showAllPayouts ? payouts : payouts.slice(0, SHORT);
  const balanceBreak = b ? breakdownFromBalance(b) : null;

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

  return (
    <>
      <section className="bl-stats" aria-label="Balance">
        <div className="bl-stat">
          <span>Available</span>
          <strong>{unknownBalance ? "—" : b ? money(b.available) : "…"}</strong>
          <small>{unknownBalance ? "Couldn't check right now" : "Ready to pay out"}</small>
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
      {balanceBreak ? (
        <section className="bl-card gx-glass" aria-labelledby="sb-payout-break-h">
          <div className="bl-card-head">
            <h2 id="sb-payout-break-h">What clients paid</h2>
          </div>
          <p className="bl-muted">The invoice stays paid in full. Fees come out of the deposit, not the invoice amount.</p>
          <PayoutBreakdown breakdown={balanceBreak} />
        </section>
      ) : null}
      <section className="bl-card gx-glass" aria-labelledby="sb-payouts-h">
        <div className="bl-card-head">
          <h2 id="sb-payouts-h">Payouts</h2>
          {role === "owner" ? (
            canPayOut ? (
              <button type="button" className="btn btn-primary" onClick={payOut} disabled={busy || !b || b.available < 100}>
                {busy ? "Paying out…" : b && b.available >= 100 ? `Pay out ${money(b.available)}` : "Nothing to pay out"}
              </button>
            ) : unknownBalance ? (
              <button type="button" className="btn btn-primary" onClick={() => void data.reload()}>
                Try again
              </button>
            ) : processor.payoutBankInStayblz ? (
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
            )
          ) : (
            <span className="bl-muted">Only the stable's owner pays out.</span>
          )}
        </div>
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
    </>
  );
}

function PayoutItem({ payout, open, onToggle }: { payout: PayoutRow; open: boolean; onToggle: () => void }) {
  const canOpen = payout.coveredKnown === true && (payout.payments?.length ?? 0) > 0;
  const failed = payout.status === "failed";
  const net = payout.netDeposit ?? payout.amount;
  const breakdown = payout.breakdown ?? null;
  return (
    <li>
      <div className="bl-payout-row">
        {canOpen ? (
          <button type="button" className="bl-payout-toggle" aria-expanded={open} onClick={onToggle}>
            <span className="bl-list-main">
              <strong>
                {dateText(payout.createdAt)} · {payout.destination.bankName ?? "Bank"} •••• {payout.destination.last4 ?? "----"}
              </strong>
              <small className={failed ? "bl-payout-fail" : undefined}>{payoutStatusLabel(payout)}</small>
            </span>
            <span className="bl-amount">{money(payout.amount)}</span>
          </button>
        ) : (
          <div className="bl-payout-toggle">
            <span className="bl-list-main">
              <strong>
                {dateText(payout.createdAt)} · {payout.destination.bankName ?? "Bank"} •••• {payout.destination.last4 ?? "----"}
              </strong>
              <small className={failed ? "bl-payout-fail" : undefined}>{payoutStatusLabel(payout)}</small>
            </span>
            <span className="bl-amount">{money(payout.amount)}</span>
          </div>
        )}
        {open && canOpen ? (
          <div className="bl-payout-covered">
            <h3>Payments in this deposit</h3>
            {(payout.payments ?? []).map((row) => {
              const split = row.breakdown ?? null;
              return (
                <div key={row.paymentId}>
                  <p className="bl-muted">
                    {row.invoiceNumber ?? "Invoice"} · {money(row.amount)}
                  </p>
                  {split ? <PayoutBreakdown breakdown={split} barnGets={row.amount} barnGetsLabel="In this deposit" compact /> : null}
                </div>
              );
            })}
            {breakdown ? <PayoutBreakdown breakdown={breakdown} barnGets={net} barnGetsLabel="Net to the bank" /> : (
              <p className="bl-muted">Net to the bank {money(net)}</p>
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
  return (
    <li>
      <div className="bl-payout-row">
        <button type="button" className="bl-payout-toggle" aria-expanded={open} onClick={onToggle}>
          <span className="bl-list-main">
            <strong>
              {payment.createdAt ? `${dateText(payment.createdAt)} · ` : ""}{title}
            </strong>
            <small>{paymentStatusLabel(payment.payoutStatus, payment.availableOn)}</small>
          </span>
          <span className="bl-amount">{money(payment.amount)}</span>
        </button>
        {open && breakdown ? <PayoutBreakdown breakdown={breakdown} compact /> : null}
        {open && !breakdown ? <p className="bl-muted">The invoice stays paid at {money(payment.invoiceAmount ?? payment.amount)}.</p> : null}
      </div>
    </li>
  );
}
