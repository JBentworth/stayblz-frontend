import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { categoryLabel, channelLabel, clientCardFee, dateText, invoiceHasHorse, invoiceIssuedShown, invoiceModeHint, invoiceStatusLabel, isTestInvoice, methodLabel, money, offlineLabel, percent, testNote, type Invoice, type Payment } from "./billingApi";
import { invoicePayoutStatusLabel } from "./stable/payouts";

/** The invoice / receipt itself: who it's from and to, every line, totals, payments and refunds. Prints cleanly.
 *  invoicePdf.ts makes the same document as a file: change one, change the other. `showFees` is for the stable's screen
 *  only: what Stayblz keeps is never printed or in the PDF, because the stable may pass those on to its client. */
export default function InvoiceView({
  invoice,
  actions,
  showFees = false,
  actionsFirst = false,
  billToHref,
  paymentAction,
}: {
  invoice: Invoice;
  actions?: ReactNode;
  showFees?: boolean;
  /** Barn Office puts get-paid actions under the invoice number, before the lines. */
  actionsFirst?: boolean;
  /** When set, the client's name opens their Barn Office page. */
  billToHref?: string | null;
  paymentAction?: (payment: Payment) => ReactNode;
}) {
  const status = invoiceStatusLabel(invoice);
  const isTest = isTestInvoice(invoice);
  const lines = invoice.lines ?? [];
  const showShare = lines.some((l) => l.shareBps !== null && l.shareBps !== undefined);
  const showHorse = invoiceHasHorse(lines);
  const issuedShown = invoiceIssuedShown(invoice);
  const payments = (invoice.payments ?? []).filter((p) => p.status !== "pending");
  const billToName = invoice.billTo?.name || "—";
  const actionBar = actions ? <div className="bl-invoice-actions">{actions}</div> : null;
  return (
    <article className="bl-invoice gx-glass" aria-labelledby="bl-invoice-title">
      <header className="bl-invoice-head">
        <div>
          <span className="bl-kicker">{invoice.status === "paid" ? "RECEIPT" : invoice.status === "draft" ? "DRAFT INVOICE" : "INVOICE"}</span>
          <h2 id="bl-invoice-title">{invoice.number ?? "Draft"}</h2>
          <span className={`bl-pill is-${status.tone}`}>{status.text}</span>
          {isTest && (
            <span className="bl-pill is-test" title={invoiceModeHint(invoice)}>
              Test
            </span>
          )}
        </div>
        <dl className="bl-invoice-dates">
          {issuedShown && (
            <div>
              <dt>Issued</dt>
              <dd>{dateText(issuedShown)}</dd>
            </div>
          )}
          {invoice.dueOn && invoice.status !== "paid" && (
            <div>
              <dt>Due</dt>
              <dd>{dateText(invoice.dueOn)}</dd>
            </div>
          )}
          {invoice.paidAt && (
            <div>
              <dt>Paid</dt>
              <dd>{dateText(invoice.paidAt)}</dd>
            </div>
          )}
          {invoice.voidedAt && (
            <div>
              <dt>Cancelled</dt>
              <dd>{dateText(invoice.voidedAt)}</dd>
            </div>
          )}
        </dl>
      </header>
      {actionsFirst && actionBar}
      <div className="bl-invoice-parties">
        <div>
          <span className="bl-label">From</span>
          <strong>{invoice.from?.name || invoice.stableName || "Stayblz"}</strong>
          {invoice.from?.email && <span>{invoice.from.email}</span>}
          {invoice.from?.phone && <span>{invoice.from.phone}</span>}
        </div>
        <div>
          <span className="bl-label">Bill to</span>
          {billToHref ? (
            <Link className="bl-invoice-client" to={billToHref}>
              {billToName}
            </Link>
          ) : (
            <strong>{billToName}</strong>
          )}
          {invoice.billTo?.company && <span>{invoice.billTo.company}</span>}
          {invoice.billTo?.email && <span>{invoice.billTo.email}</span>}
          {invoice.billTo?.line1 && <span>{invoice.billTo.line1}</span>}
          {(invoice.billTo?.city || invoice.billTo?.postal) && <span>{[invoice.billTo.city, invoice.billTo.region, invoice.billTo.postal].filter(Boolean).join(", ")}</span>}
        </div>
      </div>
      <div className="bl-table-wrap">
        <table className="bl-table bl-lines">
          <caption className="sr-only">Invoice lines</caption>
          <thead>
            <tr>
              <th scope="col">Description</th>
              {showHorse && <th scope="col">Horse</th>}
              <th scope="col" className="num">Qty</th>
              <th scope="col" className="num">Price</th>
              {showShare && <th scope="col" className="num">Share</th>}
              <th scope="col" className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <span className="bl-line-desc">{l.description}</span>
                  <small>
                    {categoryLabel[l.category] ?? l.category}
                    {l.serviceOn ? ` · ${dateText(l.serviceOn)}` : ""}
                    {l.taxable ? " · Taxed" : ""}
                  </small>
                </td>
                {showHorse && <td data-label="Horse">{l.horseName || "—"}</td>}
                <td className="num" data-label="Qty">{Number(l.quantity).toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                <td className="num" data-label="Price">{money(l.unit)}</td>
                {showShare && <td className="num" data-label="Share">{l.shareBps ? percent(l.shareBps) : "100%"}</td>}
                <td className="num" data-label="Amount">{money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="bl-totals">
        <div>
          <dt>Subtotal</dt>
          <dd>{money(invoice.subtotal)}</dd>
        </div>
        {invoice.discount > 0 && (
          <div>
            <dt>Discount{invoice.couponCode ? ` (${invoice.couponCode})` : ""}</dt>
            <dd>−{money(invoice.discount)}</dd>
          </div>
        )}
        {invoice.tax > 0 && (
          <div>
            <dt>Tax ({percent(invoice.taxRateBps)})</dt>
            <dd>{money(invoice.tax)}</dd>
          </div>
        )}
        <div className="is-total">
          <dt>Total</dt>
          <dd>{money(invoice.total)}</dd>
        </div>
        {invoice.paid > 0 && (
          <div>
            <dt>Paid</dt>
            <dd>−{money(invoice.paid)}</dd>
          </div>
        )}
        {invoice.refunded > 0 && (
          <div>
            <dt>Refunded</dt>
            <dd>{money(invoice.refunded)}</dd>
          </div>
        )}
        {invoice.status === "open" && (
          <div className="is-due">
            <dt>Amount due</dt>
            <dd>{money(invoice.due)}</dd>
          </div>
        )}
      </dl>
      {invoice.memo && <p className="bl-memo">{invoice.memo}</p>}
      {invoice.periodStart && invoice.periodEnd && (
        <p className="bl-muted">
          Covers {dateText(invoice.periodStart)} to {dateText(invoice.periodEnd)}.
        </p>
      )}
      {payments.length > 0 && (
        <section className="bl-invoice-payments" aria-label="Payments">
          <h3>Payments</h3>
          <ul>
            {payments.map((p) => {
              const fee = p.status === "succeeded" ? clientCardFee(p) : null;
              const barnOnline = showFees && p.channel !== "offline";
              const barnInvoiceAmount = barnOnline && fee ? fee.invoiceAmount : p.amount;
              const payoutLine = barnOnline && p.status === "succeeded" ? invoicePayoutStatusLabel(p.payoutStatus, p.availableOn) : "";
              return (
              <li key={p.id}>
                <span>
                  {dateText(p.createdAt)} · {p.channel === "offline" ? offlineLabel[p.offlineKind ?? ""] ?? "Recorded" : `${channelLabel[p.channel]}${methodLabel(p.method) ? ` · ${methodLabel(p.method)}` : ""}`}
                  {p.reference ? ` · ${p.reference}` : ""}
                </span>
                <span className={`bl-pay-status is-${p.status}`}>
                  {p.status === "succeeded" ? "Paid" : p.status === "processing" ? "Clearing" : "Failed"}
                  {p.status === "failed" && p.failureMessage ? `: ${p.failureMessage}` : ""}
                </span>
                <strong className={barnOnline && fee ? "bl-no-print" : undefined}>{money(barnInvoiceAmount)}</strong>
                {barnOnline && fee ? <strong className="bl-print-only">{money(p.amount)}</strong> : null}
                {fee && !showFees && (
                  <small>
                    Invoice {money(fee.invoiceAmount)} · Card processing fee {money(fee.fee)} · Total {money(fee.total)}
                  </small>
                )}
                {fee && showFees && (
                  <small className="bl-print-only">
                    Invoice {money(fee.invoiceAmount)} · Card processing fee {money(fee.fee)} · Total {money(fee.total)}
                  </small>
                )}
                {showFees && p.status === "succeeded" && p.channel !== "offline" ? (
                  <small className="bl-no-print bl-invoice-payout">
                    {payoutLine ? `${payoutLine} · ` : ""}
                    <Link to="/workspace/billing/payouts">View payout details</Link>
                  </small>
                ) : null}
                {p.refunded > 0 && <small>Refunded {money(p.refunded)}</small>}
                {paymentAction?.(p)}
              </li>
              );
            })}
          </ul>
        </section>
      )}
      {!actionsFirst && actionBar}
      {isTest && <p className="bl-fineprint">{testNote(invoice)}</p>}
    </article>
  );
}
