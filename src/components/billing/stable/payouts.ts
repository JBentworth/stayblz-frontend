import { ApiError } from "../../../api";
import { fmtDay } from "../../../appTime";
import { dateText, money, type Payment } from "../billingApi";
import type { Payout } from "./stableBillingApi";

/** Calendar dates from the API stay YYYY-MM-DD. Anything else is ignored so a date is never invented. */
export function calendarDate(value: unknown): string | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export function calendarDateText(value: unknown): string {
  const day = calendarDate(value);
  return day ? dateText(day) : "";
}

export type PayoutMoneyStatus = "pending" | "available" | "paid_out" | "offline" | "refunded" | "disputed";

export interface FeeBreakdown {
  invoiceAmount: number;
  cardFeePaid: number;
  processingFee: number | null;
  stayblzFee: number | null;
  combinedFee: number | null;
  barnKeeps: number;
  refunded: number;
  disputed: number;
  remaining: number;
  splitKnown: boolean;
}

export interface PayoutBalance {
  available: number;
  pending: number;
  gross: number;
  fees: number;
  refunds: number;
  disputes?: number;
  paidOut: number;
  test?: boolean;
  availableOn?: string | null;
  firstPayoutWaiting?: boolean | null;
  processorBalanceKnown?: boolean;
  /** True when the API fell back to ledger figures because Stripe could not be read. */
  processorBalanceFallback?: boolean;
  breakdown?: FeeBreakdown | null;
}

export interface PayoutPayment extends Payment {
  feeCents?: number;
  netCents?: number;
  payoutStatus?: PayoutMoneyStatus;
  availableOn?: string | null;
  breakdown?: FeeBreakdown | null;
}

export interface CoveredPayment {
  paymentId: string;
  invoiceNumber: string | null;
  amount: number;
  breakdown?: FeeBreakdown | null;
}

export interface PayoutRow extends Payout {
  test?: boolean;
  coveredKnown?: boolean;
  payments?: CoveredPayment[];
  breakdown?: FeeBreakdown | null;
  netDeposit?: number;
}

export interface PayoutsPage {
  balance: PayoutBalance;
  payouts: PayoutRow[];
  payments?: PayoutPayment[];
}

export type BreakdownLine = { key: string; label: string; amount: number; tone?: "in" | "out" | "total" };

const n = (value: unknown) => (Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : 0);

function asBreakdown(value: unknown): FeeBreakdown | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.invoiceAmount !== "number" && typeof row.barnKeeps !== "number") return null;
  const splitKnown = row.splitKnown === true;
  return {
    invoiceAmount: n(row.invoiceAmount),
    cardFeePaid: n(row.cardFeePaid),
    processingFee: row.processingFee == null ? null : n(row.processingFee),
    stayblzFee: row.stayblzFee == null ? null : n(row.stayblzFee),
    combinedFee: row.combinedFee == null ? null : n(row.combinedFee),
    barnKeeps: n(row.barnKeeps),
    refunded: n(row.refunded),
    disputed: n(row.disputed),
    remaining: n(row.remaining),
    splitKnown,
  };
}

/** Use the API breakdown when present. Older payments keep one combined fee unless a stored split is already on the row. */
export function breakdownFromPayment(payment: Pick<PayoutPayment, "amount" | "fee" | "net" | "refunded" | "cardFee" | "platformFee" | "invoiceAmount" | "breakdown" | "dispute">): FeeBreakdown | null {
  const given = asBreakdown(payment.breakdown);
  if (given) return given;
  if (payment.fee == null && payment.net == null && payment.breakdown == null) return null;
  const amount = n(payment.amount);
  const fee = n(payment.fee);
  const refunded = n(payment.refunded);
  const cardFeePaid = Math.max(0, n(payment.cardFee));
  const invoiceAmount = payment.invoiceAmount != null ? n(payment.invoiceAmount) : Math.max(0, amount - cardFeePaid);
  const platform = payment.platformFee != null ? n(payment.platformFee) : null;
  const splitKnown = platform != null && (fee === 0 || platform > 0);
  const stayblzFee = splitKnown ? platform : null;
  const processingFee = splitKnown ? Math.max(0, fee - (platform ?? 0)) : null;
  const combinedFee = splitKnown ? null : fee;
  const barnKeeps = payment.net != null ? n(payment.net) : amount - fee;
  const disputed = disputeHold(payment.dispute);
  return {
    invoiceAmount,
    cardFeePaid,
    processingFee,
    stayblzFee,
    combinedFee,
    barnKeeps,
    refunded,
    disputed,
    remaining: Math.max(0, barnKeeps - refunded - disputed),
    splitKnown,
  };
}

function disputeHold(dispute: Payment["dispute"]): number {
  if (!dispute) return 0;
  if (dispute.status === "won" || dispute.status === "closed") return 0;
  return Math.max(0, n(dispute.amount) + n(dispute.fee));
}

/** Older payouts responses have gross and fees only. Show one combined fee line and do not invent a split. */
export function breakdownFromBalance(balance: PayoutBalance): FeeBreakdown | null {
  const given = asBreakdown(balance.breakdown);
  if (given) return given;
  if (balance.gross == null && balance.fees == null) return null;
  const invoiceAmount = n(balance.gross);
  const combinedFee = n(balance.fees);
  const refunded = n(balance.refunds);
  const disputed = n(balance.disputes);
  const barnKeeps = Math.max(0, invoiceAmount - combinedFee);
  return {
    invoiceAmount,
    cardFeePaid: 0,
    processingFee: null,
    stayblzFee: null,
    combinedFee,
    barnKeeps,
    refunded,
    disputed,
    remaining: Math.max(0, barnKeeps - refunded - disputed),
    splitKnown: false,
  };
}

export function breakdownLines(breakdown: FeeBreakdown, opts: { barnGets?: number; barnGetsLabel?: string } = {}): BreakdownLine[] {
  const lines: BreakdownLine[] = [{ key: "invoice", label: "Invoice payments", amount: breakdown.invoiceAmount, tone: "in" }];
  if (breakdown.cardFeePaid > 0) lines.push({ key: "card", label: "Card fee paid by client", amount: breakdown.cardFeePaid, tone: "in" });
  if (breakdown.splitKnown) {
    if ((breakdown.processingFee ?? 0) !== 0) lines.push({ key: "processing", label: "Processing fee", amount: -(breakdown.processingFee ?? 0), tone: "out" });
    if ((breakdown.stayblzFee ?? 0) !== 0) lines.push({ key: "stayblz", label: "Stayblz fee", amount: -(breakdown.stayblzFee ?? 0), tone: "out" });
  } else if ((breakdown.combinedFee ?? 0) !== 0) {
    lines.push({ key: "combined", label: "Fees", amount: -(breakdown.combinedFee ?? 0), tone: "out" });
  }
  if (breakdown.refunded > 0) lines.push({ key: "refunded", label: "Refunds", amount: -breakdown.refunded, tone: "out" });
  if (breakdown.disputed > 0) lines.push({ key: "disputed", label: "Disputes", amount: -breakdown.disputed, tone: "out" });
  const barnGets = opts.barnGets ?? (breakdown.refunded > 0 || breakdown.disputed > 0 ? breakdown.remaining : breakdown.barnKeeps);
  lines.push({ key: "barn", label: opts.barnGetsLabel ?? "You get", amount: barnGets, tone: "total" });
  return lines;
}

/** Invoice detail uses a quieter line than the Payouts page. Dates stay calendar dates, without a year. */
export function invoicePayoutStatusLabel(status: PayoutMoneyStatus | undefined, availableOn?: string | null): string {
  if (status === "available") return "Ready to pay out";
  if (status === "paid_out") return "Paid out";
  if (status === "refunded") return "Refunded";
  if (status === "disputed") return "Disputed";
  if (status === "pending") {
    const day = calendarDate(availableOn);
    return day ? `On its way, expected ${fmtDay(day, { month: "short", day: "numeric" })}` : "On its way";
  }
  return "";
}

export function paymentStatusLabel(status: PayoutMoneyStatus | undefined, availableOn?: string | null): string {
  if (status === "available") return "Available to pay out";
  if (status === "paid_out") return "Paid out";
  if (status === "refunded") return "Refunded";
  if (status === "disputed") return "Disputed";
  if (status === "offline") return "Recorded";
  if (status === "pending") {
    const when = calendarDateText(availableOn);
    return when ? `On its way · expected ${when}` : "On its way";
  }
  return "Paid";
}

export function friendlyPayoutFailure(message: string | null | undefined): string {
  const reason = (message ?? "").trim().replace(/[.]+$/, "");
  if (!reason) return "";
  if (/stripe balance|isn't enough available|not enough available|insufficient/i.test(reason)) {
    return "This money isn't available to pay out yet";
  }
  return reason;
}

export function payoutStatusLabel(payout: Pick<PayoutRow, "status" | "arrivesOn" | "failureMessage">): string {
  if (payout.status === "paid") {
    const when = calendarDateText(payout.arrivesOn);
    return when ? `Paid out · arrives about ${when}` : "Paid out";
  }
  if (payout.status === "failed") {
    const detail = friendlyPayoutFailure(payout.failureMessage);
    return detail ? `Didn't go through: ${detail}. The money is back in the balance.` : "Didn't go through. The money is back in the balance.";
  }
  return "In progress";
}

export function timingNote(firstPayoutWaiting: boolean | null | undefined): string {
  if (firstPayoutWaiting === true) {
    return "The first payout usually takes about 7 days after the first payment. This wait happens once.";
  }
  return "Card payments usually take about 2 business days to become available for payout.";
}

export const SETUP_TIMING_NOTE =
  "After a client pays by card, the first payout usually takes about 7 days. Later card payments usually take about 2 business days.";

export function processorUnknown(balance: PayoutBalance | null | undefined): boolean {
  return balance?.processorBalanceKnown === false && balance.processorBalanceFallback !== true;
}

export function onlinePayments(rows: PayoutPayment[] | undefined): PayoutPayment[] {
  return (rows ?? []).filter((row) => row.channel !== "offline" && row.payoutStatus !== "offline" && row.status === "succeeded");
}

const PAYOUT_ERRORS: Record<string, string> = {
  payout_balance_unavailable: "We couldn't check the barn's Stripe balance right now. Try again in a minute. Nothing was paid out.",
  insufficient_balance: "This money isn't available to pay out yet. Card payments stay pending until they are released.",
  idempotency_conflict: "This payout request was already used for something else. Refresh and try again.",
  payout_not_found: "That payout wasn't found.",
  payment_not_found: "That payment wasn't found.",
  payouts_not_enabled: "Payouts aren't switched on for this barn yet. Finish setting up payments first.",
  no_payout_account: "Add a payout bank account in Settings first.",
  payout_too_small: "Payouts start at $1.00.",
  payout_unconfirmed: "We couldn't confirm the payout yet. Try again in a minute; it won't be sent twice.",
};

export function payoutErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code && PAYOUT_ERRORS[error.code]) {
      if (error.code === "insufficient_balance" && error.message.trim()) return error.message;
      if (error.code === "payout_balance_unavailable") return PAYOUT_ERRORS.payout_balance_unavailable;
      return PAYOUT_ERRORS[error.code];
    }
    if (error.status === 503 && /stripe balance|payout_balance/i.test(error.message)) return PAYOUT_ERRORS.payout_balance_unavailable;
    if (error.message.trim()) return error.message;
  }
  return error instanceof Error && error.message.trim() ? error.message : "The payout didn't go through.";
}

export function payoutFailedNotice(payout: { status?: string; failureMessage?: string | null; failure_message?: string | null }): string {
  const detail = friendlyPayoutFailure(payout.failureMessage ?? payout.failure_message);
  return detail ? `This payout didn't go through: ${detail}. The money is back in your balance.` : "This payout didn't go through. The money is back in your balance.";
}

export function shortBankName(name: string | null | undefined): string {
  const raw = (name ?? "").trim();
  if (!raw) return "the connected bank";
  if (/chase/i.test(raw)) return "Chase";
  if (/wells\s*fargo/i.test(raw)) return "Wells Fargo";
  if (/bank of america|bofa/i.test(raw)) return "Bank of America";
  if (/citi/i.test(raw)) return "Citi";
  if (/capital one/i.test(raw)) return "Capital One";
  if (/us bank|u\.s\. bank/i.test(raw)) return "U.S. Bank";
  if (/pnc/i.test(raw)) return "PNC";
  return raw.replace(/\s*,?\s*(N\.?A\.?|NATIONAL ASSOCIATION)\s*$/i, "").trim() || raw;
}

export function paymentLeadAmount(payment: Pick<PayoutPayment, "amount" | "invoiceAmount" | "cardFee" | "breakdown">): number {
  if (payment.breakdown?.invoiceAmount != null) return payment.breakdown.invoiceAmount;
  if (payment.invoiceAmount != null) return payment.invoiceAmount;
  const card = Math.max(0, Number(payment.cardFee) || 0);
  return Math.max(0, payment.amount - card);
}

export function paymentYouGet(payment: Pick<PayoutPayment, "amount" | "fee" | "net" | "breakdown">): number | null {
  if (payment.breakdown?.barnKeeps != null) return payment.breakdown.remaining ?? payment.breakdown.barnKeeps;
  if (payment.net != null) return payment.net;
  if (payment.fee != null) return payment.amount - payment.fee;
  return null;
}

export function formatBreakdownAmount(cents: number): string {
  return money(cents);
}
