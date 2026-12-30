import { ApiError } from "../../../api";
import type { Invoice } from "../billingApi";

const MAIL_ERRORS: Record<string, string> = {
  confirm_required: "Confirm this send first.",
  body_required: "Write the message before sending.",
  billing_staff_only: "Only the barn owner or a manager can send this.",
  invoice_not_found: "That invoice wasn't found.",
  not_found: "That client wasn't found.",
  route_not_found: "This isn't available yet.",
  invoice_not_open: "Only an unpaid invoice can be emailed.",
  invoice_not_paid: "Only a paid invoice can resend a receipt.",
  invoice_not_draft: "This invoice can't be sent that way.",
  client_email_missing: "This client has no email on file. Add their email, then try again.",
  already_sent: "This was just sent. Wait a couple of minutes before sending it again.",
  send_in_progress: "This is already being sent. Wait for it to finish.",
  invoice_not_payable: "A pay link couldn't be made for this invoice.",
  email_failed: "The email didn't go through. Try again in a minute.",
  email_unavailable: "Email isn't set up right now. Copy the pay link and send it yourself.",
};

/** Address for a confirmation: recipient, else the invoice bill-to email, else the client record. */
export function invoiceRecipient(invoice: Pick<Invoice, "recipient" | "billTo">, clientEmail?: string | null) {
  const named = typeof invoice.recipient === "string" ? invoice.recipient.trim() : "";
  if (named) return named;
  const onInvoice = (invoice.billTo?.email ?? "").trim();
  if (onInvoice) return onInvoice;
  return (clientEmail ?? "").trim();
}

export function invoiceMailError(error: unknown, fallback = "That didn't go through. Try again.") {
  if (error instanceof ApiError && error.code && MAIL_ERRORS[error.code]) return MAIL_ERRORS[error.code];
  if (error instanceof ApiError || error instanceof Error) return error.message || fallback;
  return fallback;
}

export function mailDelivered(result: { delivered?: boolean }) {
  return result.delivered === true;
}
