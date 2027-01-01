import type { Payment } from "../billingApi";

export type CollectedPayment = Pick<Payment, "amount" | "cardFee" | "invoiceAmount" | "status" | "createdAt" | "receipt" | "fee" | "net" | "refunded">;

function feeOf(payment: CollectedPayment): number {
  if (typeof payment.cardFee === "number" && payment.cardFee > 0) return payment.cardFee;
  const receiptFee = payment.receipt?.find((row) => row.label === "Card processing fee")?.amount;
  return typeof receiptFee === "number" && receiptFee > 0 ? receiptFee : 0;
}

/**
 * Amount the barn actually receives, matching Payouts "You get":
 * charged total minus processing and the Stayblz fee, then refunds.
 * Card fees paid by the client are already inside the charged total.
 */
export function paymentNetCents(payment: CollectedPayment): number {
  const refunded = typeof payment.refunded === "number" && Number.isFinite(payment.refunded) ? payment.refunded : 0;
  if (typeof payment.net === "number" && Number.isFinite(payment.net)) return Math.max(0, payment.net - refunded);
  if (typeof payment.fee === "number" && Number.isFinite(payment.fee) && typeof payment.amount === "number") {
    return Math.max(0, payment.amount - payment.fee - refunded);
  }
  if (typeof payment.invoiceAmount === "number" && Number.isFinite(payment.invoiceAmount)) return Math.max(0, payment.invoiceAmount - refunded);
  return Math.max(0, (payment.amount ?? 0) - feeOf(payment) - refunded);
}

/** Amount charged to the client, including any card fee. */
export function paymentChargedCents(payment: CollectedPayment): number {
  const fee = feeOf(payment);
  if (typeof payment.invoiceAmount === "number" && Number.isFinite(payment.invoiceAmount)) return payment.invoiceAmount + fee;
  return payment.amount ?? 0;
}

export function cardFeeCents(payment: CollectedPayment): number {
  return feeOf(payment);
}

export function sumNetPaid(payments: CollectedPayment[] | null, from: string | null, to: string, dayOf: (value: string | null | undefined) => string, inSpan: (day: string, from: string | null, to: string) => boolean) {
  return (payments ?? [])
    .filter((row) => row.status === "succeeded" && inSpan(dayOf(row.createdAt), from, to))
    .reduce((n, row) => n + paymentNetCents(row), 0);
}

export function sumCardFees(payments: CollectedPayment[] | null, from: string | null, to: string, dayOf: (value: string | null | undefined) => string, inSpan: (day: string, from: string | null, to: string) => boolean) {
  return (payments ?? [])
    .filter((row) => row.status === "succeeded" && inSpan(dayOf(row.createdAt), from, to))
    .reduce((n, row) => n + cardFeeCents(row), 0);
}

export function sumCharged(payments: CollectedPayment[] | null, from: string | null, to: string, dayOf: (value: string | null | undefined) => string, inSpan: (day: string, from: string | null, to: string) => boolean) {
  return (payments ?? [])
    .filter((row) => row.status === "succeeded" && inSpan(dayOf(row.createdAt), from, to))
    .reduce((n, row) => n + paymentChargedCents(row), 0);
}

/** Last 30 days of barn net, matching Payouts "You get". */
export function last30NetCents(payments: CollectedPayment[] | null, now = new Date()) {
  const from = new Date(now.getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  const to = now.toISOString().slice(0, 10);
  return sumNetPaid(payments, from, to, (value) => (value ? value.slice(0, 10) : ""), (day, start, end) => !!day && (!start || day >= start) && day <= end);
}

export function collectedInclFeeLabel(feeCents: number, money: (cents: number) => string): string {
  return feeCents > 0 ? `Collected (incl. ${money(feeCents)} card fee)` : "Collected";
}
