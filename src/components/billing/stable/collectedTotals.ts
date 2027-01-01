import type { Payment } from "../billingApi";

export type CollectedPayment = Pick<Payment, "amount" | "cardFee" | "invoiceAmount" | "status" | "createdAt" | "receipt">;

function feeOf(payment: CollectedPayment): number {
  if (typeof payment.cardFee === "number" && payment.cardFee > 0) return payment.cardFee;
  const receiptFee = payment.receipt?.find((row) => row.label === "Card processing fee")?.amount;
  return typeof receiptFee === "number" && receiptFee > 0 ? receiptFee : 0;
}

/** Invoice amount the barn keeps. Card fees sit on top of this. */
export function paymentNetCents(payment: CollectedPayment): number {
  if (typeof payment.invoiceAmount === "number" && Number.isFinite(payment.invoiceAmount)) return payment.invoiceAmount;
  return Math.max(0, (payment.amount ?? 0) - feeOf(payment));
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

export function collectedInclFeeLabel(feeCents: number, money: (cents: number) => string): string {
  return feeCents > 0 ? `Collected (incl. ${money(feeCents)} card fee)` : "Collected";
}
