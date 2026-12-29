import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../../../api";
import Modal from "../../Modal";
import { useConfirm } from "../../ui/Confirm";
import DialogHead from "../../ui/DialogHead";
import InvoiceView from "../InvoiceView";
import PrintInvoice from "../PrintInvoice";
import { dateText, methodLabel, money, offlineLabel, type Invoice, type Payment } from "../billingApi";
import { useLoad } from "../useLoad";
import InvoiceEditor from "./InvoiceEditor";
import { RefundDialog, TakePaymentDialog } from "./PaymentDialogs";
import PaymentsNotice from "./PaymentsNotice";
import { payLink, paymentsReady, useStableBilling, type Merchant, type Rate } from "./stableBillingApi";
import { useFeatures } from "../../../features/flags";
import SmsNotice, { SmsPayLink, smsBlock } from "./SmsNotice";
import { PaidFeatureRecord, usePaidFeature } from "../PaidFeature";
import { fmtDateTime } from "../../../appTime";

const EVENT_WORDS: Record<string, string> = {
  "invoice.sent": "Sent",
  "invoice.voided": "Cancelled",
  "invoice.written_off": "Written off as bad debt",
  "payment.succeeded": "Payment received",
  "payment.failed": "Payment failed",
  "payment.processing": "Bank payment started",
  "payment.refunded": "Refunded",
  "invoice.collect_failed": "Autopay try failed",
  "payment.needs_action": "Waiting for the client's bank check",
  "refund.returned": "Refund came back",
};
const DISPUTE_WORDS: Record<string, string> = {
  needs_response: "Disputed: waiting for a reply",
  under_review: "Disputed: under review",
  won: "Dispute won",
  lost: "Dispute lost",
  closed: "Dispute closed",
};
const NO_PHONE_NOTE = "This client has no phone number, so a text cannot be sent.";
const disputeOpen = (p: Payment) => p.dispute?.status === "needs_response" || p.dispute?.status === "under_review" || p.dispute?.status === "lost";

/** Missing write-off route or unapplied migration: keep the invoice unchanged and say so in plain words. */
function writeOffUnavailable(error: unknown) {
  if (!(error instanceof ApiError)) return false;
  return (
    error.status === 404 ||
    error.status === 501 ||
    error.code === "route_not_found" ||
    error.status === 503 ||
    error.code === "schema_pending" ||
    error.code === "write_off_unavailable"
  );
}

function writeOffErrorMessage(error: unknown) {
  if (writeOffUnavailable(error)) {
    const pending = error instanceof ApiError && (error.status === 503 || error.code === "schema_pending" || error.code === "write_off_unavailable");
    return pending
      ? "Write-off isn't ready yet. The invoice was not changed."
      : "Write-off isn't available on this server yet. The invoice was not changed.";
  }
  return error instanceof Error ? error.message : "That didn't work.";
}

/** Confirm writing off an open balance as bad debt. The reason is optional and stays on the barn's books. */
function WriteOffDialog({
  invoice,
  onClose,
  onConfirm,
}: {
  invoice: Invoice;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal label={`Write off ${invoice.number ?? "this invoice"}?`} onClose={busy ? () => undefined : onClose} className="gx-layer bl-dialog" role="alertdialog" describedBy="sb-write-off-text">
      <DialogHead kicker="BAD DEBT" title={`Write off ${invoice.number ?? "this invoice"}?`} onClose={busy ? undefined : onClose} />
      <form
        className="dlg bl-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await onConfirm(reason);
          } catch (err) {
            setError(writeOffErrorMessage(err));
            setBusy(false);
          }
        }}
      >
        <p className="dlg-text" id="sb-write-off-text">
          This clears the remaining {money(invoice.due)} out of open receivables and records it as bad debt for accounting and taxes. The client is not emailed.
        </p>
        <label className="bl-field">
          <span className="ld-label">
            Reason / note <em>Optional</em>
          </span>
          <input
            value={reason}
            maxLength={300}
            placeholder="Uncollectible balance — for tax records"
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {error && (
          <p className="bl-error" role="alert">
            {error}
          </p>
        )}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" data-autofocus onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-danger" disabled={busy}>
            {busy ? "Writing off…" : "Write off"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** One invoice for the stable: send it, share its pay link, take payments, refund, cancel, write off. */
export default function StableInvoiceDetail({ id, fees, merchant, role }: { id: string; fees?: Record<string, Rate>; merchant?: Merchant | null; role?: string }) {
  const billing = useStableBilling();
  const flags = useFeatures();
  const texting = usePaidFeature("sms");
  const confirm = useConfirm();
  const navigate = useNavigate();
  const inv = useLoad(() => billing.invoice(id).then((r) => r.invoice), [billing, id]);
  const [editing, setEditing] = useState(false);
  const [taking, setTaking] = useState(false);
  const [writingOff, setWritingOff] = useState(false);
  const [refunding, setRefunding] = useState<Payment | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needPay, setNeedPay] = useState(false);
  // SB-083: the phone a text would go to. The server texts the client's current phone, or else the phone saved on the invoice.
  const smsClientId = flags.sms && inv.data?.status === "open" && !(inv.data.billTo?.phone ?? "").trim() ? inv.data.clientId ?? null : null;
  const [clientPhone, setClientPhone] = useState<{ id: string; phone: string } | null>(null);
  useEffect(() => {
    if (!smsClientId) return;
    let live = true;
    billing.clientSms(smsClientId).then(
      (r) => live && setClientPhone({ id: smsClientId, phone: (r.phone ?? "").trim() }),
      () => live && setClientPhone({ id: smsClientId, phone: "" }),
    );
    return () => {
      live = false;
    };
  }, [billing, smsClientId]);

  const reload = inv.reload;
  useEffect(() => {
    if (!inv.data?.inFlight) return;
    const t = window.setInterval(() => document.visibilityState === "visible" && void reload(), 20_000);
    return () => window.clearInterval(t);
  }, [inv.data?.inFlight, reload]);

  if (inv.error && !inv.data)
    return (
      <section className="bl-card gx-glass" role="alert">
        <p className="bl-error">{inv.error}</p>
        <div className="bl-actions">
          <Link className="btn btn-quiet" to="/workspace/billing/invoices">
            All invoices
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => void inv.reload()}>
            Try again
          </button>
        </div>
      </section>
    );
  if (!inv.data) return <p className="bl-muted" role="status">Loading the invoice…</p>;
  const invoice: Invoice = inv.data;
  if (editing && invoice.status === "draft")
    return (
      <InvoiceEditor
        invoice={invoice}
        onSaved={(saved) => {
          setEditing(false);
          inv.setData(null);
          void inv.reload();
          setNotice(saved.status === "draft" ? "Draft saved." : `${saved.number} was sent.`);
        }}
      />
    );

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError("");
    try {
      await fn();
      setNotice(done);
      await inv.reload();
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }
  const link = payLink(invoice.payToken);
  const succeeded = (invoice.payments ?? []).filter((p) => p.status === "succeeded" && p.amount > p.refunded);
  const phoneChecked = !smsClientId || clientPhone?.id === smsClientId;
  const hasPhone = !!(invoice.billTo?.phone ?? "").trim() || (!!smsClientId && clientPhone?.id === smsClientId && !!clientPhone.phone);
  const noPhone = phoneChecked && !hasPhone;

  return (
    <>
      {flags.sms && <SmsNotice />}
      {flags.sms && <PaidFeatureRecord feature={texting.feature} />}
      <SmsPayLink show={needPay} />
      {notice && <p className="bl-ok" role="status">{notice}</p>}
      {error && <p className="bl-error" role="alert">{error}</p>}
      {(invoice.status === "draft" || invoice.status === "open") && <PaymentsNotice merchant={merchant} role={role} known={merchant !== undefined} />}
      <InvoiceView
        invoice={invoice}
        showFees
        actions={
          <>
            {invoice.status === "draft" && (
              <>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => {
                  const ok = await confirm({ title: `Send ${money(invoice.total)} invoice to ${invoice.billTo?.name}?`, message: "It gets its number and a pay link. Sent invoices can't be edited, only cancelled.", confirmLabel: "Send invoice" });
                  if (ok) await act(() => billing.sendInvoice(invoice.id), "Sent. Share the pay link with your client.");
                }}>
                  Send
                </button>
                <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setEditing(true)}>
                  Edit
                </button>
                <button type="button" className="btn btn-quiet" disabled={busy} onClick={async () => {
                  const ok = await confirm({ title: "Delete this draft?", message: "Its charges go back to Waiting to be billed.", confirmLabel: "Delete draft", tone: "danger" });
                  if (!ok) return;
                  setBusy(true);
                  try {
                    await billing.voidInvoice(invoice.id);
                    navigate("/workspace/billing/invoices", { replace: true });
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "It couldn't be deleted.");
                    setBusy(false);
                  }
                }}>
                  Delete draft
                </button>
              </>
            )}
            {invoice.status === "open" && (
              <>
                {!invoice.inFlight && (
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setTaking(true)}>
                    Take a payment
                  </button>
                )}
                {flags.sms && (
                  <button
                    type="button"
                    className={`btn btn-quiet${noPhone ? " is-no-phone" : ""}`}
                    disabled={busy || !phoneChecked || noPhone}
                    title={noPhone ? NO_PHONE_NOTE : undefined}
                    aria-describedby={noPhone ? "sb-sms-no-phone" : undefined}
                    onClick={() => void (async () => {
                      if (noPhone || !phoneChecked) return;
                    if (!(await texting.ensure())) return;
                    await act(async () => {
                      setNeedPay(false);
                      try {
                        await billing.sendInvoiceSms(invoice.id);
                      } catch (e) {
                        if (smsBlock(e)) setNeedPay(true);
                        throw e;
                      }
                    }, "Text sent with the amount and pay link.");
                  })()}>
                    Send invoice by text
                  </button>
                )}
                {flags.sms && invoice.status === "open" && noPhone && (
                  <p className="bl-hint bl-sms-no-phone" id="sb-sms-no-phone">
                    {NO_PHONE_NOTE}
                  </p>
                )}
                {link && (
                  <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => navigator.clipboard?.writeText(link).then(() => setNotice("Pay link copied. Send it to your client by text, email or chat."), () => setNotice(link))}>
                    Copy pay link
                  </button>
                )}
                <button type="button" className="btn btn-quiet" disabled={busy} onClick={async () => {
                  const ok = await confirm({ title: "Make a new pay link?", message: "The old link stops working. Use this if a link was sent to the wrong person.", confirmLabel: "New link" });
                  if (ok) await act(() => billing.newLink(invoice.id), "New pay link made. The old one no longer works.");
                }}>
                  New link
                </button>
                {invoice.paid === 0 && !invoice.inFlight && (
                  <button type="button" className="btn btn-quiet" disabled={busy} onClick={async () => {
                    const ok = await confirm({ title: `Cancel ${invoice.number}?`, message: "The pay link stops working and its charges can be billed again. The number isn't reused.", confirmLabel: "Cancel invoice", tone: "danger" });
                    if (ok) await act(() => billing.voidInvoice(invoice.id), `${invoice.number} was cancelled.`);
                  }}>
                    Cancel invoice
                  </button>
                )}
                {invoice.due > 0 && !invoice.inFlight && (
                  <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setWritingOff(true)}>
                    Write off
                  </button>
                )}
              </>
            )}
            <PrintInvoice invoice={invoice} />
          </>
        }
      />
      {link && invoice.status === "open" && (
        <section className="bl-card gx-glass bl-no-print" aria-labelledby="sb-link-h">
          <h2 id="sb-link-h">Pay link</h2>
          <p className="bl-muted">
            {paymentsReady(merchant)
              ? "Anyone with this link can see and pay this bill, without a Stayblz account."
              : "Anyone with this link can see this bill. Card and bank payment stay off until this barn finishes payments setup; the client can still pay cash or cheque."}
          </p>
          <label className="bl-field">
            <span className="sr-only">Pay link</span>
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          </label>
          {invoice.autoCollect && <p className="bl-hint">Autopay is on for this client: we'll charge their saved card on {dateText(invoice.nextAttemptAt ?? invoice.dueOn)}.</p>}
        </section>
      )}
      {succeeded.length > 0 && (
        <section className="bl-card gx-glass bl-no-print" aria-labelledby="sb-refund-h">
          <h2 id="sb-refund-h">Refunds</h2>
          <ul className="bl-list">
            {succeeded.map((p) => (
              <li key={p.id}>
                <span className="bl-list-main">
                  <strong>{p.channel === "offline" ? offlineLabel[p.offlineKind ?? ""] ?? "Recorded" : methodLabel(p.method)}</strong>
                  <small>
                    {dateText(p.createdAt)} · {money(p.amount)}
                    {p.refunded ? ` · ${money(p.refunded)} refunded` : ""}
                  </small>
                  {p.dispute && (
                    <span className={`bl-pill ${p.dispute.status === "won" ? "is-ok" : "is-danger"}`}>
                      {DISPUTE_WORDS[p.dispute.status] ?? "Disputed"}
                      {p.dispute.respondBy && (p.dispute.status === "needs_response" || p.dispute.status === "under_review") ? ` · reply by ${dateText(p.dispute.respondBy)}` : ""}
                    </span>
                  )}
                </span>
                {/* A chargeback already takes the money back: a refund too would pay the client twice. */}
                {!disputeOpen(p) && (
                  <button type="button" className="btn btn-quiet" onClick={() => setRefunding(p)}>
                    Refund
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(invoice.events?.length ?? 0) > 0 && (
        <details className="bl-card gx-glass bl-no-print">
          <summary>History</summary>
          <ul className="bl-list">
            {invoice.events!.map((e, i) => (
              <li key={i}>
                <span className="bl-list-main">
                  <strong>{EVENT_WORDS[e.event] ?? e.event}</strong>
                  <small>{fmtDateTime(e.at)}</small>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {writingOff && (
        <WriteOffDialog
          invoice={invoice}
          onClose={() => setWritingOff(false)}
          onConfirm={async (reason) => {
            await billing.writeOffInvoice(invoice.id, reason);
            setWritingOff(false);
            setNotice(`${invoice.number} was written off as bad debt.`);
            await inv.reload();
          }}
        />
      )}
      {taking && (
        <TakePaymentDialog
          invoice={invoice}
          fees={fees}
          onClose={() => setTaking(false)}
          onDone={(m) => {
            setTaking(false);
            setNotice(m);
            void inv.reload();
          }}
        />
      )}
      {refunding && (
        <RefundDialog
          payment={refunding}
          refund={(body) => billing.refund(refunding.id, body)}
          onClose={() => setRefunding(null)}
          onDone={(m) => {
            setRefunding(null);
            setNotice(m);
            void inv.reload();
          }}
        />
      )}
    </>
  );
}
