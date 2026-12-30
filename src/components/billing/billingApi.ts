import { api, apiRaw, ApiError } from "../../api";
import { rememberProcessor, type ProcessorConfig } from "./processor/processor";
import type { PaymentAction } from "./processor/bankCheck";
import { fmt, fmtDay, zoneDateInput } from "../../appTime";

/**
 * Stayblz Billing on the page: shapes from the API (backend routes/billing.ts, stableBilling.ts, pay.ts,
 * adminBilling.ts) and small helpers. Money is always whole cents; only `money()` turns it into words.
 */

export type Interval = "month" | "year";
export interface CatalogItem {
  id: string;
  kind: "plan" | "product";
  family: string;
  name: string;
  description: string;
  amount: number;
  currency: string;
  interval: Interval | null;
  trialDays: number;
  features: string[];
  effect: string | null;
  effectDays: number | null;
}
export interface Method {
  id: string;
  type: "card" | "bank";
  brand: string;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
  bankName: string;
  holderName: string;
  test: boolean;
}
export type SubStatus = "incomplete" | "trialing" | "active" | "past_due" | "canceled";
export interface Subscription {
  id: string;
  planId: string;
  family: string;
  status: SubStatus;
  plan: { name: string; features: string[]; interval: Interval } | null;
  amount: number;
  interval: Interval;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  trialEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  endedAt: string | null;
  cancelReason: string | null;
  pendingPlanId: string | null;
  pendingPlan: { name: string; amount: number; interval: Interval } | null;
  methodId: string | null;
  couponCode: string | null;
  discountLeft: number | null;
  openInvoice: Invoice | null;
}
export type InvoiceStatus = "draft" | "open" | "paid" | "void" | "uncollectible";
export interface InvoiceLine {
  id: string;
  category: string;
  description: string;
  quantity: number;
  unit: number;
  shareBps: number | null;
  taxable: boolean;
  amount: number;
  horseId: string | null;
  horseName: string;
  serviceOn: string | null;
  chargeId: string | null;
}
export type Channel = "card" | "bank" | "keyed" | "reader" | "offline";
export interface Payment {
  id: string;
  invoiceId: string;
  channel: Channel;
  method: { type?: string; brand?: string; last4?: string; bankName?: string };
  offlineKind?: string | null;
  reference?: string;
  amount: number;
  fee?: number;
  net?: number;
  refunded: number;
  /** Credit-card surcharge charged on top of the invoice. Missing or 0 means no fee line. */
  cardFee?: number;
  /** Stayblz platform fee. Taken from the barn; never printed on the client receipt. */
  platformFee?: number;
  invoiceAmount?: number;
  receipt?: { label: string; amount: number }[];
  status: "pending" | "processing" | "succeeded" | "failed";
  failureCode?: string | null;
  failureMessage?: string | null;
  test?: boolean;
  auto?: boolean;
  createdAt: string;
  settlesAt?: string | null;
  /** Waiting for the payer's bank check (3-D Secure). */
  needsAction?: boolean;
  /** A chargeback on this payment (the card holder asked their bank for the money back). */
  dispute?: { status: "needs_response" | "under_review" | "won" | "lost" | "closed"; amount: number; fee: number; reason: string; respondBy: string | null } | null;
  invoiceNumber?: string;
  stableName?: string | null;
  client?: string;
  kind?: string;
}
export interface Refund {
  id: string;
  paymentId: string;
  amount: number;
  reason: string;
  note: string;
  status: string;
  createdAt: string;
}
export interface Invoice {
  id: string;
  number: string | null;
  issuer: "stayblz" | "stable";
  kind: "subscription" | "purchase" | "stable";
  status: InvoiceStatus;
  stableId: string | null;
  stableName: string | null;
  from: { name: string; email: string; phone: string } | null;
  billTo: { name?: string; email?: string; company?: string; phone?: string; line1?: string; city?: string; region?: string; postal?: string; country?: string };
  clientId?: string | null;
  subtotal: number;
  discount: number;
  couponCode: string | null;
  taxRateBps: number;
  tax: number;
  total: number;
  paid: number;
  refunded: number;
  due: number;
  allowCard: boolean;
  allowBank: boolean;
  memo: string;
  dueOn: string | null;
  issuedAt: string | null;
  paidAt: string | null;
  voidedAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  autoCollect?: boolean;
  attempts?: number;
  nextAttemptAt?: string | null;
  inFlight: boolean;
  /** Paid with test money or, with nothing paid online yet, billing is in test mode. The server works it out per invoice. */
  test?: boolean;
  /** True when this invoice is not a test invoice. Missing means the page uses `test`. */
  livemode?: boolean;
  createdAt: string;
  /** Exact timestamp from GET. Sent back unchanged when editing a sent invoice. */
  updatedAt?: string;
  /** Present when the backend can say whether a sent invoice may be edited. Missing on older backends. */
  canEdit?: boolean;
  editBlockedReason?: string | null;
  lines?: InvoiceLine[];
  payments?: Payment[];
  refunds?: Refund[];
  payToken?: string | null;
  autopay?: boolean;
  events?: { event: string; at: string; detail: Record<string, unknown> }[];
  /** Present when the barn email API is on. Missing means an older backend: hide the new email actions. */
  emailActions?: {
    sendDraft: boolean;
    emailInvoice: boolean;
    sendReminder: boolean;
    resendReceipt: boolean;
    emailOnFile: boolean;
  };
  /** Address the barn email API will use. Null means none. Missing means fall back to billTo, then the client. */
  recipient?: string | null;
}
export interface Overview {
  settings: { mode: "test" | "live"; enforcePaywalls: boolean };
  provider: { name: string; live: boolean };
  processor?: ProcessorConfig;
  profile: { name: string; email: string; line1: string; line2: string; city: string; region: string; postal: string; country: string; defaultMethodId: string | null } | null;
  methods: Method[];
  hasPaymentMethodOnFile?: boolean;
  paymentMethodCount?: number;
  subscriptions: Subscription[];
  features: string[];
  /** Plan families you've had before: no second free trial there. */
  trialUsed: string[];
  bills: Invoice[];
  autopay: { stableId: string; stableName: string; methodId: string }[];
  billers: { stableId: string; stableName: string }[];
  catalog: CatalogItem[];
}

/* ---------- Helpers ---------- */

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const money = (cents: number | null | undefined) => usd.format((cents ?? 0) / 100);
export const percent = (bps: number) => `${(bps / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
export const per = (interval: Interval | null | undefined) => (interval === "year" ? "/year" : interval === "month" ? "/month" : "");
export const dateText = (iso: string | null | undefined, withYear = true) =>
  iso
    ? (iso.length === 10 ? fmtDay : fmt)(iso, {
        month: "short",
        day: "numeric",
        ...(withYear ? { year: "numeric" } : {}),
      })
    : "";
/** Dollars typed by a person → whole cents (null when it isn't a valid amount). */
export function parseDollars(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, "");
  if (!/^-?\d*(\.\d{0,2})?$/.test(clean) || clean === "" || clean === "-" || clean === ".") return null;
  const [whole, frac = ""] = clean.replace("-", "").split(".");
  const cents = Number(whole || "0") * 100 + Number((frac + "00").slice(0, 2));
  return clean.startsWith("-") ? -cents : cents;
}
export const centsToInput = (cents: number) => (cents / 100).toFixed(2);

/** One key per payment attempt: retrying the same attempt (after a network error) can't charge twice. */
export function newKey() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
/** A result we don't know yet (connection lost, processor unconfirmed): keep the key for the retry. */
export const unknownOutcome = (error: unknown) =>
  error instanceof ApiError && (error.status === 0 || error.code === "payment_unconfirmed" || error.code === "refund_unconfirmed" || error.code === "payout_unconfirmed");

/** Client receipt lines for a credit-card surcharge. Null when there is no fee to print. Never includes the platform fee. */
export function clientCardFee(payment: Pick<Payment, "amount" | "cardFee" | "invoiceAmount" | "receipt">) {
  const receiptFee = payment.receipt?.find((row) => row.label === "Card processing fee")?.amount;
  const fee = typeof payment.cardFee === "number" ? payment.cardFee : typeof receiptFee === "number" ? receiptFee : 0;
  if (!(fee > 0)) return null;
  const invoiceAmount = typeof payment.invoiceAmount === "number" ? payment.invoiceAmount : payment.amount - fee;
  const total = payment.receipt?.find((row) => row.label === "Total")?.amount ?? payment.amount;
  return { fee, invoiceAmount, total };
}

export const methodLabel = (m: { type?: string; brand?: string; last4?: string; bankName?: string } | null | undefined) => {
  if (!m || !m.last4) return "";
  const brand = m.type === "bank" ? m.bankName || "Bank account" : ({ visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover" } as Record<string, string>)[m.brand ?? ""] ?? "Card";
  return `${brand} •••• ${m.last4}`;
};
export const channelLabel: Record<Channel, string> = {
  card: "Card",
  bank: "Bank transfer",
  keyed: "Card by phone",
  reader: "Card reader",
  offline: "Recorded",
};
export const offlineLabel: Record<string, string> = { cash: "Cash", check: "Check", bank_transfer: "Bank transfer (outside Stayblz)", other: "Other" };
export const categoryLabel: Record<string, string> = {
  training: "Training / day rate",
  board: "Board",
  vet: "Vet",
  farrier: "Farrier",
  transport: "Shipping",
  race_fees: "Entry & race fees",
  jockey: "Jockey fees",
  supplies: "Supplies",
  breeding: "Breeding / stud fee",
  sale: "Sale / deposit",
  other: "Other",
  credit: "Credit",
  subscription: "Plan",
  purchase: "Purchase",
};
export const CHARGE_CATEGORIES = ["training", "board", "vet", "farrier", "transport", "race_fees", "jockey", "supplies", "breeding", "sale", "other", "credit"] as const;

/** Open invoice whose due date is before today in Mountain Time. Due today is still Due. */
export function invoiceIsOverdue(invoice: Pick<Invoice, "status" | "dueOn">, today = zoneDateInput()) {
  return invoice.status === "open" && !!invoice.dueOn && invoice.dueOn < today;
}

/** Cents still due on invoices that are overdue in Mountain Time. */
export function invoiceOverdueCents(invoices: Pick<Invoice, "status" | "dueOn" | "due">[], today = zoneDateInput()) {
  return invoices.reduce((sum, invoice) => (invoiceIsOverdue(invoice, today) ? sum + (invoice.due || 0) : sum), 0);
}

export const invoiceStatusLabel = (i: Pick<Invoice, "status" | "dueOn" | "inFlight" | "paid" | "refunded" | "total">) => {
  if (i.status === "open" && i.inFlight) return { text: "Payment processing", tone: "info" };
  if (invoiceIsOverdue(i)) return { text: "Overdue", tone: "danger" };
  if (i.status === "open" && i.paid > 0) return { text: "Part paid", tone: "warn" };
  if (i.status === "paid" && i.refunded > 0) return { text: i.refunded >= i.paid ? "Refunded" : "Part refunded", tone: "muted" };
  return (
    {
      draft: { text: "Draft", tone: "muted" },
      open: { text: "Due", tone: "warn" },
      paid: { text: "Paid", tone: "ok" },
      void: { text: "Cancelled", tone: "muted" },
      uncollectible: { text: "Not collected", tone: "danger" },
    } as Record<string, { text: string; tone: string }>
  )[i.status];
};
/** Test unless this invoice's own livemode or test flag says it is real. A missing flag stays test. */
export const isTestInvoice = (i: Pick<Invoice, "test" | "livemode">) => (typeof i.livemode === "boolean" ? !i.livemode : i.test !== false);
export const invoiceModeLabel = (i: Pick<Invoice, "test" | "livemode">) => (isTestInvoice(i) ? "Test" : "Live");
/** Hover text for the Test pill, so a trainer can tell test money from a real payment. */
export const invoiceModeHint = (i: Pick<Invoice, "test" | "livemode">) =>
  isTestInvoice(i) ? "Test money. No real payment." : "Real payment, not a test.";
const dayOf = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");
/** A date written in the invoice memo, such as a carried-over QuickBooks invoice date. */
export function memoOriginalDay(memo: string | null | undefined) {
  if (!memo) return "";
  const iso = memo.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const us = memo.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2}|\d{2})\b/);
  if (!us) return "";
  const year = us[3].length === 2 ? `20${us[3]}` : us[3];
  return `${year}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
}
/** Issued date to show. A carried-over bill whose due date is before the import day uses the memo date, or hides Issued. */
export function invoiceIssuedShown(invoice: Pick<Invoice, "issuedAt" | "dueOn" | "memo">) {
  const issued = dayOf(invoice.issuedAt);
  if (!issued) return null;
  if (invoice.dueOn && invoice.dueOn < issued) return memoOriginalDay(invoice.memo) || null;
  return invoice.issuedAt;
}
export const invoiceHasHorse = (lines: Invoice["lines"]) => (lines ?? []).some((line) => !!(line.horseName ?? "").trim());
/** The small print on a test invoice or receipt (isTestInvoice), on the page and in the PDF. Real ones have none. */
export const testNote = (i: Pick<Invoice, "status">) => `Test mode: this ${i.status === "paid" ? "receipt" : "invoice"} is from Stayblz's billing test. No real money moved.`;
export const subStatusLabel = (s: Subscription) => {
  if (s.status === "active" && s.cancelAtPeriodEnd) return { text: "Ending", tone: "warn" };
  if (s.status === "trialing" && s.cancelAtPeriodEnd) return { text: "Trial ending", tone: "warn" };
  return (
    {
      incomplete: { text: "Payment needed", tone: "danger" },
      trialing: { text: "Free trial", tone: "info" },
      active: { text: "Active", tone: "ok" },
      past_due: { text: "Payment failed", tone: "danger" },
      canceled: { text: "Ended", tone: "muted" },
    } as Record<string, { text: string; tone: string }>
  )[s.status];
};

/* ---------- Calls ---------- */

/** A payment answer: `action` = the payer's bank wants a check first (HTTP 202; see processor/bankCheck.ts). */
type Paid<T> = T & { action?: PaymentAction };

const asList = <T,>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value : []);

export const billingApi = {
  overview: (signal?: AbortSignal) =>
    api.get<Overview>("/api/billing/overview", { signal }).then((o) => {
      rememberProcessor(o?.processor);
      // A reply that's missing a list must not blank Billing (the page reads .length on each one).
      return {
        ...o,
        settings: o?.settings ?? { mode: "test", enforcePaywalls: false },
        provider: o?.provider ?? { name: "", live: false },
        profile: o?.profile ?? null,
        methods: asList(o?.methods),
        subscriptions: asList(o?.subscriptions),
        features: asList(o?.features),
        trialUsed: asList(o?.trialUsed),
        bills: asList(o?.bills),
        autopay: asList(o?.autopay),
        billers: asList(o?.billers),
        catalog: asList(o?.catalog),
      };
    }),
  /** Saving a card with a real processor, step 1: its setup secret for the hosted fields (null for the test processor). */
  startSetup: (type: "card" | "bank") => api.post<{ clientSecret: string | null }>("/api/billing/methods/setup", { type }),
  /** After the bank check: how your payment ended (202 again = the bank hasn't answered yet). */
  checkPayment: (id: string, testAction?: "approve" | "fail") =>
    api.post<Paid<{ payment: Payment; invoice: Invoice; paid: boolean }>>(`/api/billing/payments/${id}/check`, testAction ? { testAction } : {}),
  saveProfile: (body: Record<string, string>) => api.put<{ ok: true }>("/api/billing/profile", body),
  addMethod: (body: Record<string, unknown>) => api.post<{ method: Method }>("/api/billing/methods", body),
  setDefault: (id: string) => api.post<{ ok: true }>(`/api/billing/methods/${id}/default`, {}),
  removeMethod: (id: string) => api.post<{ ok: true }>(`/api/billing/methods/${id}/remove`, {}),
  subscribe: (body: { planId: string; methodId: string; coupon?: string; key: string }) =>
    api.post<Paid<{ subscription: Subscription; payment: Payment | null }>>("/api/billing/subscriptions", body),
  cancel: (id: string) => api.post<{ subscription: Subscription }>(`/api/billing/subscriptions/${id}/cancel`, {}),
  resume: (id: string) => api.post<{ subscription: Subscription }>(`/api/billing/subscriptions/${id}/resume`, {}),
  change: (id: string, body: { planId?: string; methodId?: string }) => api.post<{ subscription: Subscription }>(`/api/billing/subscriptions/${id}/change`, body),
  paySubscription: (id: string, body: { methodId: string; key: string }) => api.post<Paid<{ subscription: Subscription; payment: Payment }>>(`/api/billing/subscriptions/${id}/pay`, body),
  checkCoupon: (code: string, planId: string) => api.post<{ code: string; discount: number; firstTotal: number; duration: string; durationMonths: number | null; percentOff: number | null; amountOff: number | null }>("/api/billing/coupons/check", { code, planId }),
  purchase: (body: { productId: string; listingId?: string; stallionId?: string; methodId: string; key: string }) => api.post<Paid<{ payment: Payment; invoice: Invoice; paid: boolean }>>("/api/billing/purchases", body),
  invoices: (before?: string) => api.get<{ invoices: Invoice[] }>(`/api/billing/invoices${before ? `?before=${encodeURIComponent(before)}` : ""}`),
  invoice: (id: string, signal?: AbortSignal) => api.get<{ invoice: Invoice; canPayOnline?: boolean }>(`/api/billing/invoices/${id}`, { signal }),
  payInvoice: (id: string, body: { methodId: string; key: string; acceptedTotalCents?: number; acceptedSurchargeCents?: number; feeTermsVersion?: string }) =>
    api.post<Paid<{ payment: Payment; invoice: Invoice; paid: boolean }>>(`/api/billing/invoices/${id}/pay`, body),
  setAutopay: (stableId: string, methodId: string, mandate?: { acceptedMandate: true; mandateVersion: string }) =>
    api.put<{ ok: true }>("/api/billing/autopay", { stableId, methodId, ...(mandate ?? {}) }),
  removeAutopay: (stableId: string) => api.post<{ ok: true }>("/api/billing/autopay/remove", { stableId }),
};

/** Saves a file made in the browser to the device's downloads. */
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Phones can take a while to start reading it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Downloads a CSV the API makes (with the session), as a file. */
export async function downloadCsv(path: string, fallbackName: string, headers?: Record<string, string>) {
  const res = await apiRaw(path, { headers });
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  saveFile(blob, name);
}
