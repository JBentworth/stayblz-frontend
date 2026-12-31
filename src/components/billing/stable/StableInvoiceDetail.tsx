import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError } from "../../../api";
import { useConfirm } from "../../ui/Confirm";
import Modal from "../../Modal";
import InvoiceView from "../InvoiceView";
import PrintInvoice from "../PrintInvoice";
import { dateText, money, type Invoice, type Payment } from "../billingApi";
import { useLoad } from "../useLoad";
import InvoiceEditor from "./InvoiceEditor";
import SentInvoiceEditor from "./SentInvoiceEditor";
import { canEditSentInvoice, draftSendEditSentence, quietEditBlockedReason } from "./invoiceEdit";
import { RefundDialog, TakePaymentDialog } from "./PaymentDialogs";
import PaymentsNotice from "./PaymentsNotice";
import { payLink, paymentsReady, useStableBilling, type Merchant } from "./stableBillingApi";
import { useFeatures } from "../../../features/flags";
import SmsNotice, { SmsPayLink, smsBlock } from "./SmsNotice";
import TurnOnTexting, { useSmsSelfServe } from "./TurnOnTexting";
import { friendlySmsError, textingIsOn } from "./smsSelfServeApi";
import "./sms-self-serve.css";
import { PaidFeatureRecord, usePaidFeature } from "../PaidFeature";
import { fmtDateTime, zoneDateInput } from "../../../appTime";
import { invoiceMailError, invoiceRecipient, mailDelivered } from "./invoiceEmail";

const EVENT_WORDS: Record<string, string> = {
  "invoice.sent": "Sent",
  "invoice.edited": "Edited",
  "invoice.emailed": "Emailed",
  "invoice.reminded": "Reminder emailed",
  "invoice.receipt_resent": "Receipt emailed",
  "invoice.voided": "Cancelled",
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
const overdue = (invoice: Invoice) => invoice.status === "open" && !!invoice.dueOn && invoice.dueOn < zoneDateInput();

type MailKind = "email" | "remind" | "receipt";
type SendPick = "invoice" | "reminder";

/** One invoice for the stable: get paid, send or remind, share the pay link, refund, cancel. */
export default function StableInvoiceDetail({ id, merchant, merchantKnown = merchant !== undefined, role }: { id: string; merchant?: Merchant | null; merchantKnown?: boolean; role?: string }) {
  const billing = useStableBilling();
  const flags = useFeatures();
  const selfServe = flags.sms && flags.smsSelfServeNumbers;
  const textingNumber = useSmsSelfServe(billing.stableId, selfServe);
  const texting = usePaidFeature("sms");
  const confirm = useConfirm();
  const navigate = useNavigate();
  const inv = useLoad(() => billing.invoice(id).then((r) => r.invoice), [billing, id]);
  const [editing, setEditing] = useState(false);
  const [taking, setTaking] = useState<"offline" | "keyed" | null>(null);
  const [refunding, setRefunding] = useState<Payment | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needPay, setNeedPay] = useState(false);
  const [sendPick, setSendPick] = useState<SendPick | null>(null);
  // The server texts the client's current phone, or else the phone saved on the invoice.
  const smsClientId = flags.sms && inv.data?.status === "open" ? inv.data.clientId ?? null : null;
  const [clientPhone, setClientPhone] = useState<{ id: string; phone: string } | null>(null);
  const mailClientId =
    inv.data?.emailActions && inv.data.clientId && !invoiceRecipient(inv.data) ? inv.data.clientId : null;
  const [clientEmail, setClientEmail] = useState<{ id: string; email: string } | null>(null);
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
  useEffect(() => {
    if (!mailClientId) return;
    let live = true;
    billing.client(mailClientId).then(
      (r) => live && setClientEmail({ id: mailClientId, email: (r.client.email ?? "").trim() }),
      () => live && setClientEmail({ id: mailClientId, email: "" }),
    );
    return () => {
      live = false;
    };
  }, [billing, mailClientId]);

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
  if (editing && invoice.status === "open" && canEditSentInvoice(invoice))
    return (
      <SentInvoiceEditor
        invoice={invoice}
        onCancel={() => setEditing(false)}
        onSaved={(saved) => {
          setEditing(false);
          inv.setData(saved);
          void inv.reload();
          setNotice(`${saved.number ?? "Invoice"} was updated.`);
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
      const fallback = e instanceof ApiError || e instanceof Error ? e.message : "That didn't work.";
      const words = invoiceMailError(e, fallback);
      setError(selfServe ? friendlySmsError(e, words) : words);
    } finally {
      setBusy(false);
    }
  }
  const link = payLink(invoice.payToken);
  const succeeded = (invoice.payments ?? []).filter((p) => p.status === "succeeded" && p.amount > p.refunded);
  const phoneChecked = !smsClientId || clientPhone?.id === smsClientId;
  const invoicePhone = (invoice.billTo?.phone ?? "").trim();
  const currentPhone = smsClientId && clientPhone?.id === smsClientId ? clientPhone.phone : "";
  const textPhone = currentPhone || invoicePhone;
  const hasPhone = !!textPhone;
  const noPhone = phoneChecked && !hasPhone;
  const who = invoice.billTo?.name || "the client";
  const clientHref = invoice.clientId ? `/workspace/billing/clients/${invoice.clientId}` : null;
  const mail = invoice.emailActions;
  const emailChecked = !mailClientId || clientEmail?.id === mailClientId;
  const mailTo = invoiceRecipient(invoice, mailClientId && clientEmail?.id === mailClientId ? clientEmail.email : "");
  const canEmailInvoice = !!mail?.emailInvoice;
  const canRemindEmail = !!mail?.sendReminder;
  const canReceipt = !!mail?.resendReceipt;
  const barnHasNumber = !selfServe || textingIsOn(textingNumber.status);
  const canText = flags.sms && invoice.status === "open" && barnHasNumber;
  const pastDue = overdue(invoice);
  const groupInvoiceSend = invoice.status === "open" && !pastDue && canEmailInvoice && canText;
  const groupReminderSend = invoice.status === "open" && pastDue && canRemindEmail && canText;
  const showEmailInvoice = canEmailInvoice && !groupInvoiceSend && !(pastDue && canRemindEmail);
  const showEmailReminder = canRemindEmail && pastDue && !groupReminderSend;
  const showTextAlone = canText && !groupInvoiceSend && !groupReminderSend;
  const textLabel = pastDue ? "Send reminder by text" : "Send invoice by text";
  const textLabelShort = pastDue ? "Text reminder" : "Text invoice";
  const missingEmail =
    !!mail && mail.emailOnFile === false && (invoice.status === "open" || invoice.status === "paid");
  // Hide card charging only after overview has loaded and the barn is definitely not ready.
  // A direct invoice load can paint before merchant arrives; paymentsReady(undefined) is false and is not proof.
  const cardsOn = !merchantKnown || paymentsReady(merchant);
  const sendWait =
    invoice.status === "open" && ((canText && !phoneChecked) || ((canEmailInvoice || canRemindEmail) && !emailChecked))
      ? "Checking how this client can be reached…"
      : "";

  async function sendText(alreadyConfirmed = false) {
    if (noPhone || !phoneChecked) return;
    if (!alreadyConfirmed) {
      const ok = await confirm({
        title: pastDue ? `Send a reminder to ${who}?` : `Text this invoice to ${who}?`,
        message: `This sends a paid text to ${textPhone} with the amount and pay link.`,
        confirmLabel: pastDue ? "Send reminder" : "Send text",
      });
      if (!ok) return;
    }
    if (!(await texting.ensure())) return;
    await act(async () => {
      setNeedPay(false);
      try {
        await billing.sendInvoiceSms(invoice.id);
      } catch (e) {
        if (smsBlock(e)) {
          if (e instanceof ApiError && e.code === "PAYMENT_METHOD_REQUIRED") {
            setNeedPay(true);
          } else if (selfServe && e instanceof ApiError && e.code === "SMS_NUMBER_REQUIRED") {
            await textingNumber.reload();
          } else {
            setNeedPay(true);
          }
        }
        throw e;
      }
    }, "Text sent with the amount and pay link.");
  }

  async function sendMail(kind: MailKind, alreadyConfirmed = false) {
    if (busy) return;
    const address = mailTo || "the email on file";
    const copy =
      kind === "remind"
        ? { title: `Email a reminder to ${who}?`, message: `This emails ${address}.`, confirmLabel: "Email reminder", done: `Reminder emailed to ${who}.` }
        : kind === "receipt"
          ? { title: `Resend the receipt to ${who}?`, message: `This emails ${address}.`, confirmLabel: "Resend receipt", done: `Receipt emailed to ${who}.` }
          : { title: `Email this invoice to ${who}?`, message: `This emails ${address}.`, confirmLabel: "Email invoice", done: `Invoice emailed to ${who}.` };
    if (!alreadyConfirmed) {
      const ok = await confirm(copy);
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const sent =
        kind === "remind" ? await billing.remindInvoice(invoice.id) : kind === "receipt" ? await billing.resendReceipt(invoice.id) : await billing.emailInvoice(invoice.id);
      if (!mailDelivered(sent)) {
        setError("The email didn't go through. Try again.");
        return;
      }
      setNotice(sent.deliveryNote || copy.done);
      await inv.reload();
    } catch (e) {
      setError(invoiceMailError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <p className={selfServe ? "bl-invoice-banner is-ok" : "bl-ok"} role="status">{notice}</p>}
      {error && !(selfServe && error.includes("No dedicated texting number")) && (
        <p className={selfServe ? "bl-invoice-banner is-error" : "bl-error"} role="alert">
          {error}
          {error.includes("payment settings") ? (
            <>
              {" "}
              <Link to="/workspace/billing/settings">Open payment settings</Link>
            </>
          ) : null}
        </p>
      )}
      {selfServe && invoice.status === "open" && textingNumber.ready && !textingIsOn(textingNumber.status) && (role === "owner" || role === "manager") && (
        <TurnOnTexting
          stableId={billing.stableId}
          role={role ?? "member"}
          status={textingNumber.status}
          onChanged={(next) => {
            textingNumber.setStatus(next);
            setError("");
            if (textingIsOn(next)) setNotice("Texting is on.");
          }}
        />
      )}
      {(invoice.status === "draft" || invoice.status === "open") && <PaymentsNotice merchant={merchant} role={role} known={merchantKnown} />}
      <InvoiceView
        invoice={invoice}
        showFees
        actionsFirst
        billToHref={clientHref}
        paymentAction={(p) => {
          const canRefund = succeeded.some((row) => row.id === p.id) && !disputeOpen(p);
          return (
            <>
              {p.dispute && (
                <span className={`bl-pill bl-no-print ${p.dispute.status === "won" ? "is-ok" : "is-danger"}`}>
                  {DISPUTE_WORDS[p.dispute.status] ?? "Disputed"}
                  {p.dispute.respondBy && (p.dispute.status === "needs_response" || p.dispute.status === "under_review") ? ` · reply by ${dateText(p.dispute.respondBy)}` : ""}
                </span>
              )}
              {canRefund && (
                <button type="button" className="btn btn-quiet bl-no-print" onClick={() => setRefunding(p)}>
                  Refund
                </button>
              )}
            </>
          );
        }}
        actions={
          <>
            {invoice.status === "draft" && (
              <>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => {
                  const address = mailTo;
                  const editLater = draftSendEditSentence(invoice.canEdit);
                  const ok = await confirm({
                    title: `Send ${money(invoice.total)} invoice to ${invoice.billTo?.name}?`,
                    message: address
                      ? `It gets its number and a pay link, and Stayblz emails ${address}.${editLater}`
                      : `It gets its number and a pay link. If this client has an email, Stayblz emails the invoice.${editLater}`,
                    confirmLabel: "Send invoice",
                  });
                  if (!ok) return;
                  if (merchantKnown && !merchant) {
                    setError("Save payment settings before sending this invoice. Clients can still pay by cash or check after it is sent.");
                    return;
                  }
                  setBusy(true);
                  setError("");
                  try {
                    const sent = await billing.sendInvoice(invoice.id);
                    setNotice(sent.deliveryNote || "Sent. Share the pay link with your client.");
                    await inv.reload();
                  } catch (e) {
                    const fallback = e instanceof ApiError || e instanceof Error ? e.message : "That didn't work.";
                    const words = invoiceMailError(e, fallback);
                    const setupNeeded = e instanceof ApiError && e.code === "payments_not_set_up";
                    setError(setupNeeded ? "Save payment settings before sending this invoice." : selfServe ? friendlySmsError(e, words) : words);
                  } finally {
                    setBusy(false);
                  }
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
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setTaking("offline")}>
                    Record check or cash
                  </button>
                )}
                {!invoice.inFlight && invoice.allowCard && cardsOn && (
                  <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setTaking("keyed")}>
                    Charge a card
                  </button>
                )}
                {groupInvoiceSend && (
                  <button type="button" className="btn btn-quiet" disabled={busy || !emailChecked || !phoneChecked} onClick={() => setSendPick("invoice")}>
                    Send invoice
                  </button>
                )}
                {groupReminderSend && (
                  <button type="button" className="btn btn-quiet" disabled={busy || !emailChecked || !phoneChecked} onClick={() => setSendPick("reminder")}>
                    Send reminder
                  </button>
                )}
                {showEmailInvoice && (
                  <button type="button" className="btn btn-quiet" disabled={busy || !emailChecked} onClick={() => void sendMail("email")}>
                    Email invoice
                  </button>
                )}
                {showEmailReminder && (
                  <button type="button" className="btn btn-quiet" disabled={busy || !emailChecked} onClick={() => void sendMail("remind")}>
                    Email reminder
                  </button>
                )}
                {showTextAlone && (
                  <button
                    type="button"
                    className={`btn btn-quiet${noPhone ? " is-no-phone" : ""}`}
                    disabled={busy || !phoneChecked || noPhone}
                    title={noPhone ? NO_PHONE_NOTE : !phoneChecked ? "Checking this client's phone…" : undefined}
                    aria-describedby={noPhone ? "sb-sms-no-phone" : sendWait ? "sb-send-wait" : undefined}
                    onClick={() => void sendText()}
                    aria-label={selfServe ? textLabel : undefined}
                  >
                    {selfServe ? (
                      <>
                        <span className="bl-text-send-wide">{textLabel}</span>
                        <span className="bl-text-send-narrow">{textLabelShort}</span>
                      </>
                    ) : (
                      textLabel
                    )}
                  </button>
                )}
                {flags.sms && invoice.status === "open" && noPhone && (
                  <p className="bl-hint bl-sms-no-phone" id="sb-sms-no-phone">
                    {NO_PHONE_NOTE}
                  </p>
                )}
                {sendWait && (
                  <p className="bl-hint bl-send-wait" id="sb-send-wait">
                    {sendWait}
                  </p>
                )}
                {busy && !notice && (
                  <p className="bl-hint bl-send-wait">
                    Sending…
                  </p>
                )}
                {missingEmail && (
                  <p className="bl-hint bl-email-missing">
                    {clientHref ? (
                      <>
                        This client has no email on file. <Link to={clientHref}>Add their email</Link> to send this by email.
                      </>
                    ) : (
                      "This client has no email on file, so this bill can't be emailed."
                    )}
                  </p>
                )}
                {link && (
                  <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => navigator.clipboard?.writeText(link).then(() => setNotice("Pay link copied. Send it to your client by text, email or chat."), () => setNotice(link))}>
                    Copy pay link
                  </button>
                )}
                {canEditSentInvoice(invoice) && (
                  <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setEditing(true)}>
                    Edit
                  </button>
                )}
                {quietEditBlockedReason(invoice) && <p className="bl-hint bl-edit-blocked">{quietEditBlockedReason(invoice)}</p>}
                <details className="bl-invoice-more">
                  <summary className="btn btn-quiet">More</summary>
                  <div className="bl-invoice-more-menu" role="menu">
                    <button type="button" className="btn btn-quiet" role="menuitem" disabled={busy} onClick={async () => {
                      const ok = await confirm({ title: "Make a new pay link?", message: "The old link stops working. Use this if a link was sent to the wrong person.", confirmLabel: "New link" });
                      if (ok) await act(() => billing.newLink(invoice.id), "New pay link made. The old one no longer works.");
                    }}>
                      Replace pay link
                    </button>
                    {/* Write off from #470 can sit here, beside Cancel invoice. */}
                    {invoice.paid === 0 && !invoice.inFlight && (
                      <button type="button" className="btn btn-quiet" role="menuitem" disabled={busy} onClick={async () => {
                        const ok = await confirm({ title: `Cancel ${invoice.number}?`, message: "The pay link stops working and its charges can be billed again. The number isn't reused.", confirmLabel: "Cancel invoice", tone: "danger" });
                        if (ok) await act(() => billing.voidInvoice(invoice.id), `${invoice.number} was cancelled.`);
                      }}>
                        Cancel invoice
                      </button>
                    )}
                  </div>
                </details>
              </>
            )}
            {invoice.status === "paid" && canReceipt && (
              <button type="button" className="btn btn-quiet" disabled={busy || !emailChecked} onClick={() => void sendMail("receipt")}>
                Resend receipt
              </button>
            )}
            {invoice.status === "paid" && missingEmail && (
              <p className="bl-hint bl-email-missing">
                {clientHref ? (
                  <>
                    This client has no email on file. <Link to={clientHref}>Add their email</Link> to resend the receipt.
                  </>
                ) : (
                  "This client has no email on file, so the receipt can't be emailed."
                )}
              </p>
            )}
            <PrintInvoice invoice={invoice} />
          </>
        }
      />
      {flags.sms && invoice.status === "open" && barnHasNumber && <SmsNotice />}
      {flags.sms && invoice.status === "open" && barnHasNumber && <PaidFeatureRecord feature={texting.feature} />}
      <SmsPayLink show={needPay} />
      {link && invoice.status === "open" && (
        <section className="bl-card gx-glass bl-no-print" aria-labelledby="sb-link-h">
          <h2 id="sb-link-h">Pay link</h2>
          <p className="bl-muted">
            {!merchantKnown
              ? "Anyone with this link can see this bill. Card and bank payment depend on this barn's payments setup."
              : paymentsReady(merchant)
                ? "Anyone with this link can see and pay this bill, without a Stayblz account."
                : "Anyone with this link can see this bill. Card and bank payment stay off until this barn finishes payments setup; the client can still pay cash or check."}
          </p>
          <label className="bl-field">
            <span className="sr-only">Pay link</span>
            <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          </label>
          {invoice.autoCollect && <p className="bl-hint">Autopay is on for this client: we'll charge their saved card on {dateText(invoice.nextAttemptAt ?? invoice.dueOn)}.</p>}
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
      {sendPick && (
        <Modal
          label={sendPick === "reminder" ? `Send a reminder to ${who}?` : `Send this invoice to ${who}?`}
          role="alertdialog"
          className="modal-sm gx-layer"
          onClose={() => !busy && setSendPick(null)}
        >
          <div className="dlg dlg-confirm">
            <h2 className="dlg-title">{sendPick === "reminder" ? `Send a reminder to ${who}?` : `Send this invoice to ${who}?`}</h2>
            <p className="dlg-text">Pick email or text. Nothing goes out until you tap one.</p>
            <div className="dlg-actions bl-send-pick">
              <button type="button" className="btn btn-quiet" data-autofocus disabled={busy} onClick={() => setSendPick(null)}>
                Cancel
              </button>
              {canText && (
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={busy || !phoneChecked || noPhone}
                  onClick={() => {
                    setSendPick(null);
                    void sendText(true);
                  }}
                >
                  {hasPhone ? `Text ${textPhone}` : "Text"}
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  const kind = sendPick === "reminder" ? "remind" : "email";
                  setSendPick(null);
                  void sendMail(kind, true);
                }}
              >
                {mailTo ? `Email ${mailTo}` : "Email"}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {taking && (
        <TakePaymentDialog
          invoice={invoice}
          startAs={taking}
          cardsOn={cardsOn}
          onClose={() => setTaking(null)}
          onDone={(m) => {
            setTaking(null);
            setNotice(m);
            void inv.reload();
          }}
          onInvoiceChanged={() => void inv.reload()}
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
