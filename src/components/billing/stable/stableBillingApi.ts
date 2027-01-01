import type { ProcessorConfig } from "../processor/processor";
import { useMemo } from "react";
import { api } from "../../../api";
import { useWorkspace } from "../../../workspace";
import { downloadCsv, type Invoice, type Payment } from "../billingApi";

/** Calls to /api/workspace/billing for the stable picked in the sidebar (owners and managers only). */
export interface Merchant {
  stable_id: string;
  /** pending = the processor's setup isn't finished; restricted = the processor paused card/bank payments. */
  status: "active" | "restricted" | "pending";
  /** Card/bank payments and payouts switched on by the processor. */
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  /** What the processor still needs from the owner, in plain words. */
  requirements?: string[];
  legal_name: string;
  business_type: "individual" | "company";
  email: string;
  phone: string;
  statement_name: string;
  payout: { bankName?: string; last4?: string; holder?: string };
  invoice_prefix: string;
  next_number: number;
  terms_days: number;
  default_memo: string;
  accept_card: boolean;
  accept_bank: boolean;
  /** When true, credit-card processing fees are added for the client. Missing means the API has not sent the toggle yet. */
  pass_card_fees?: boolean;
  passCardFees?: boolean;
  test: boolean;
}
export interface Rate {
  bps: number;
  fixed: number;
  cap: number;
}
export interface StableOverviewData {
  role: "owner" | "manager" | "member";
  stableName: string;
  settings: { mode: string; fees: Record<"card" | "bank" | "keyed" | "reader", Rate>; payoutDelayDays: number };
  merchant: Merchant | null;
  balance: {
    available: number;
    pending: number;
    gross: number;
    fees: number;
    refunds: number;
    paidOut: number;
    availableOn?: string | null;
    firstPayoutWaiting?: boolean | null;
    processorBalanceKnown?: boolean;
    processorBalanceFallback?: boolean;
    breakdown?: import("./payouts").FeeBreakdown | null;
  };
  invoices: { drafts: number; open: number; openTotal: number; overdue: number; overdueTotal: number; paid30: number };
  charges: { unbilled: number; unbilledTotal: number };
  clients: number;
  recentPayments: Payment[];
}
/** A barn client who already has a Stayblz account. */
export interface StayblzMember {
  id?: string;
  userId?: string;
  name?: string;
  /** In-app path, such as /community/people/:id. */
  profilePath?: string;
}
/** An invite the owner already sent. Nothing here is sent on its own. */
export interface StayblzInvite {
  status?: string;
  invitedAt?: string | null;
  sentAt?: string | null;
  createdAt?: string | null;
  at?: string | null;
  url?: string | null;
}
export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  notes: string;
  archived: boolean;
  owed?: number;
  overdue?: number;
  stayblzMember?: StayblzMember | null;
  stayblzInvite?: StayblzInvite | null;
}
/** Answer from POST /clients/:id/invite. A missing url means the caller uses the signup fallback. */
export interface ClientInviteResult {
  url?: string;
  link?: string;
  inviteUrl?: string;
  delivered?: boolean;
  sent?: boolean;
  providerActive?: boolean;
  provider?: string;
  status?: string;
  invitedAt?: string;
  sentAt?: string;
  invite?: {
    url?: string;
    link?: string;
    status?: string;
    invitedAt?: string;
    sentAt?: string;
    delivered?: boolean;
    providerActive?: boolean;
    provider?: string;
    channel?: string;
  };
}
/** One customer's page: horses and shares, every invoice, totals, charges waiting to be billed. */
export interface ClientPage {
  client: Client;
  horses: { horseId: string; name: string; shareBps: number }[];
  invoices: Invoice[];
  charges: Charge[];
  totals: { billed: number; paid: number; owed: number; overdue: number; lastPaidAt: string | null };
}
export interface HorseOwners {
  id: string;
  name: string;
  owners: { clientId: string; name: string; shareBps: number }[];
  billedBps: number;
}
export interface Charge {
  id: string;
  horseId: string | null;
  horseName: string;
  clientId: string | null;
  category: string;
  description: string;
  quantity: number;
  unit: number;
  amount: number;
  serviceOn: string;
  status: "unbilled" | "billed";
}
export interface Payout {
  id: string;
  amount: number;
  status: "pending" | "paid" | "failed";
  destination: { bankName?: string; last4?: string };
  arrivesOn: string | null;
  failureMessage: string | null;
  createdAt: string;
  test?: boolean;
  coveredKnown?: boolean;
  payments?: { paymentId: string; invoiceNumber: string | null; amount: number; breakdown?: import("./payouts").FeeBreakdown | null }[];
  breakdown?: import("./payouts").FeeBreakdown | null;
  netDeposit?: number;
}
export type LineDraft = {
  category: string;
  description: string;
  quantity: number;
  unitCents: number;
  taxable?: boolean;
  horseId?: string | null;
  serviceOn?: string | null;
  shareBps?: number | null;
  chargeId?: string | null;
};

export interface CollectionChase {
  clientId: string;
  clientName: string;
  balanceCents: number;
  days: number;
  risk: "on_time" | "slow" | "at_risk";
  reason: string;
  numbers: string[];
  imported: boolean;
  held: boolean;
}
export interface CollectionActivity {
  id: string;
  kind: string;
  clientId: string | null;
  detail: string;
  at: string;
  on: string | null;
  amountCents: number | null;
}
export interface CollectionSettings {
  enabled: boolean;
  includeImported: boolean;
  includeHeld: boolean;
  cadenceDays: number[];
  quietStartHour: number;
  quietEndHour: number;
}
export interface CollectionBoard {
  summary: { outstandingCents: number; clients: number; attention: number; sentence: string };
  aging: { current: number; d1_30: number; d31_60: number; d61_90: number; d90: number };
  trend: string;
  chase: CollectionChase[];
  earlyWarnings?: { clientId: string; clientName: string; risk: string; reason: string; balanceCents: number; days: number }[];
  activity: CollectionActivity[];
  settings: CollectionSettings & { sms: boolean };
  digest: string;
}
export interface SmsUsage {
  sms: boolean;
  from: string | null;
  priceCentsPerSegment: number;
  month: { messages: number; segments: number; billedCents: number };
}
export interface ClientSms {
  phone: string | null;
  optedOut: boolean;
  from: string | null;
  priceCentsPerSegment: number;
  month: SmsUsage["month"];
  messages: { id: string; direction: string; body: string; status: string; created_at: string }[];
}
export interface CollectionDraft {
  subject: string;
  body: string;
  channel: string;
  sms: boolean;
  clientId: string;
}
export type AgingBucketId = "current" | "d1_30" | "d31_60" | "d61_90" | "d90";
export interface AgingReportData {
  asOf: string;
  timeZone: "America/Denver";
  outstandingCents: number;
  invoiceCount: number;
  clientCount: number;
  buckets: Record<AgingBucketId, number>;
  clients: {
    clientId: string;
    clientName: string;
    outstandingCents: number;
    oldestDays: number;
    invoiceCount: number;
    buckets: Record<AgingBucketId, number>;
    invoices: {
      id: string;
      number: string | null;
      dueOn: string | null;
      daysOverdue: number;
      bucket: AgingBucketId;
      bucketLabel: string;
      balanceCents: number;
      totalCents: number;
      paidCents: number;
      status: string;
    }[];
  }[];
}

export interface AnnaOffer {
  monthlyCents: number;
  yearlyCents: number;
  foundingMonthlyCents: number;
  foundingMonths: number;
  plusMonthlyCents: number;
  monthlySummary: string;
  yearlySummary: string;
  foundingSummary: string;
  plusSummary: string;
  /** False when the barn has not approved Anna yet. Missing means the API did not say. */
  approved?: boolean;
  /** True while Anna pricing is on hold. The price screen and Approve Anna stay hidden. */
  pricingHeld?: boolean;
}
export interface AnnaStatus {
  name: string;
  welcome: string;
  suggestedPrompts: string[];
  checklist?: { steps: { id: string; label: string; done: boolean; path: string }[]; done: number; total: number };
  offer?: AnnaOffer;
}
export interface HorseStatement {
  horse: { id: string; name: string; photoUrl: string | null };
  partners: { clientId: string; name: string; shareBps: number }[];
  charges: { id: string; description: string; amountCents: number; ownerCents: number; receiptName: string | null; receiptUrl: string | null }[];
  invoices: { id: string; number: string | null; status: string; totalCents: number }[];
  entries: { raceDate: string; raceNumber: number | null; track: string }[];
  results: { raceDate: string; finish: string; track: string }[];
  purses?: { id: string; raceDate: string; track: string; earningsCents: number; trainerCents: number; stakeCents: number; netCents: number; creditBill: boolean; credited: boolean }[];
  recaps?: { id: string; raceDate: string; track: string; finish: string; notes: string; photoName: string; billed: boolean }[];
}
export interface AnnaPendingRecipient {
  name: string;
  amountCents?: number;
}
export interface AnnaPendingInvoice {
  number?: string;
  clientName?: string;
  amountCents?: number;
}
export interface AnnaTurn {
  threadId: string;
  reply: string;
  pendingAction: {
    id: string;
    kind: string;
    title: string;
    summary: string;
    confirmLabel: string;
    amountCents?: number;
    feeCents?: number;
    recipients?: Array<string | AnnaPendingRecipient>;
    invoices?: AnnaPendingInvoice[];
  } | null;
  suggestedPrompts: string[];
  navigateTo: string | null;
  highlight: string | null;
  speaker: string;
}

const BASE = "/api/workspace/billing";

export function useStableBilling() {
  const { active } = useWorkspace();
  const stableId = active?.id ?? "";
  return useMemo(() => {
    const headers = { "X-Stayblz-Stable": stableId };
    const get = <T,>(path: string, signal?: AbortSignal, timeoutMs?: number) => api.get<T>(BASE + path, { headers, signal, timeoutMs });
    const post = <T,>(path: string, body: unknown = {}) => api.post<T>(BASE + path, body, { headers });
    const patch = <T,>(path: string, body: unknown) => api.patch<T>(BASE + path, body, { headers });
    const put = <T,>(path: string, body: unknown) => api.put<T>(BASE + path, body, { headers });
    return {
      stableId,
      overview: (signal?: AbortSignal) => get<StableOverviewData>("/overview", signal),
      setup: (options?: { signal?: AbortSignal; timeoutMs?: number }) =>
        get<{
          merchant: Merchant | null;
          suggested: { legalName: string; statementName: string; invoicePrefix: string };
          processor?: ProcessorConfig;
          needsNewSetup?: boolean;
          /** Present only after the preview-message backend is deployed. */
          payPreviewMessage?: string;
        }>("/setup", options?.signal, options?.timeoutMs),
      saveSetup: (body: Record<string, unknown>) => put<{ ok: true }>("/setup", body),
      savePayPreviewMessage: (payPreviewMessage: string) =>
        patch<{ ok: true; payPreviewMessage: string }>("/setup", { payPreviewMessage }),
      /** The processor's own onboarding page for the owner (null = nothing to do, e.g. the test processor). */
      onboarding: () => post<{ url: string | null }>("/setup/onboarding", {}),
      /** Ask the processor whether payments are switched on now. */
      refreshSetup: () => post<{ chargesEnabled?: boolean; payoutsEnabled?: boolean; status?: string }>("/setup/refresh", {}),
      clients: (archived = false) => get<{ clients: Client[] }>(`/clients${archived ? "?archived=1" : ""}`),
      client: (id: string, signal?: AbortSignal) => get<ClientPage>(`/clients/${id}`, signal),
      addClient: (body: Partial<Client>) => post<{ client: Client }>("/clients", body),
      editClient: (id: string, body: Partial<Client>) => patch<{ client: Client }>(`/clients/${id}`, body),
      archiveClient: (id: string, archived: boolean) => post<{ ok: true }>(`/clients/${id}/archive`, { archived }),
      /**
       * Owner-only. Nothing goes out until this is called.
       * Same base as the other client calls: POST /api/workspace/billing/clients/:id/invite.
       */
      inviteClient: (id: string, channel: "link" | "sms" | "email") =>
        post<ClientInviteResult>(`/clients/${encodeURIComponent(id)}/invite`, { channel }),
      horses: () => get<{ horses: HorseOwners[] }>("/horses"),
      setOwners: (horseId: string, owners: { clientId: string; shareBps: number }[]) => put<{ owners: number; totalBps: number }>(`/horses/${horseId}/owners`, { owners }),
      splitRules: () => get<{ rules: { category: string; mode: string; clientId: string | null }[] }>("/split-rules"),
      saveSplitRule: (body: { category: string; mode: string; clientId?: string | null }) => post<{ category: string; mode: string; clientId: string | null }>("/split-rules", { ...body, confirm: true }),
      shareChanges: (horseId: string) => get<{ changes: { id: string; effectiveOn: string; owners: { clientId: string; shareBps: number }[] }[] }>(`/split-rules/horses/${horseId}`),
      saveShareChange: (horseId: string, body: { effectiveOn: string; owners: { clientId: string; shareBps: number }[] }) =>
        post<{ id: string; effectiveOn: string }>(`/split-rules/horses/${horseId}`, { ...body, confirm: true }),
      charges: (status: "unbilled" | "billed" | "all" = "unbilled") => get<{ charges: Charge[] }>(`/charges?status=${status}`),
      addCharge: (body: Record<string, unknown>) => post<{ charge: Charge }>("/charges", body),
      editCharge: (id: string, body: Record<string, unknown>) => patch<{ charge: Charge }>(`/charges/${id}`, body),
      removeCharge: (id: string) => post<{ ok: true }>(`/charges/${id}/remove`),
      billOwners: (body: { through?: string | null; horseIds?: string[] }) =>
        post<{ invoices: Invoice[]; skipped: { chargeId: string; horseName: string; description: string; amount: number; reason: string }[] }>("/bill-owners", body),
      horsePnl: (from: string, to: string) =>
        get<{
          from: string;
          to: string;
          billedCents: number;
          purseCents: number;
          incomeCents: number;
          expenseCents: number;
          netCents: number;
          horses: { id: string; name: string; billedCents: number; purseCents: number; incomeCents: number; expenseCents: number; netCents: number }[];
          owners: { id: string; name: string; paidCents: number; earnedCents: number; paidForItselfCents: number; incomeCents: number; expenseCents: number; netCents: number }[];
          lines: { on: string; kind: "billed" | "purse" | "expense"; horseId: string | null; horseName: string; ownerId: string | null; ownerName: string; description: string; amountCents: number }[];
        }>(`/horse-pnl?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
      billCheck: (through: string) =>
        get<{ through: string; ready: boolean; summary: string; items: { kind: string; horseName: string; on: string; detail: string }[] }>(`/bill-check?through=${encodeURIComponent(through)}`),
      invoices: (status = "", clientId = "", before = "") =>
        get<{ invoices: Invoice[]; hasMore?: boolean; nextBefore?: string | null; limit?: number }>(
          `/invoices?${new URLSearchParams({ ...(status ? { status } : {}), ...(clientId ? { clientId } : {}), ...(before ? { before } : {}) })}`,
        ),
      invoice: (id: string, signal?: AbortSignal) => get<{ invoice: Invoice }>(`/invoices/${id}`, signal),
      createInvoice: (body: Record<string, unknown>) => post<{ invoice: Invoice }>("/invoices", body),
      saveInvoice: (id: string, body: Record<string, unknown>) => put<{ invoice: Invoice }>(`/invoices/${id}`, body),
      sendInvoice: (id: string) => post<{ invoice: Invoice; delivered?: boolean; deliveryNote?: string; emailActions?: Invoice["emailActions"] }>(`/invoices/${id}/send`),
      emailInvoice: (id: string) => post<{ invoice: Invoice; delivered?: boolean; deliveryNote?: string; emailActions?: Invoice["emailActions"] }>(`/invoices/${id}/email`, { confirm: true }),
      remindInvoice: (id: string) => post<{ invoice: Invoice; delivered?: boolean; deliveryNote?: string; emailActions?: Invoice["emailActions"] }>(`/invoices/${id}/remind`, { confirm: true }),
      resendReceipt: (id: string) => post<{ invoice: Invoice; delivered?: boolean; deliveryNote?: string; emailActions?: Invoice["emailActions"] }>(`/invoices/${id}/receipt`, { confirm: true }),
      voidInvoice: (id: string) => post<{ invoice?: Invoice; deleted?: boolean }>(`/invoices/${id}/void`),
      newLink: (id: string) => post<{ payToken: string }>(`/invoices/${id}/link`),
      takePayment: (id: string, body: Record<string, unknown>) => post<{ payment: Payment; invoice: Invoice; paid: boolean }>(`/invoices/${id}/payments`, body),
      refund: (paymentId: string, body: Record<string, unknown>) => post<{ refund: { status: string; amount_cents: number } }>(`/payments/${paymentId}/refund`, body),
      payments: () => get<{ payments: Payment[] }>("/payments"),
      payouts: () => get<{ balance: StableOverviewData["balance"]; payouts: Payout[]; payments?: Payment[] }>("/payouts"),
      payout: (body: { amountCents?: number; key: string }) =>
        post<{ payout: { status: string; amount_cents: number; arrives_on: string | null; failure_message?: string | null; failureMessage?: string | null } }>("/payouts", body),
      exportCsv: (kind: "payments" | "invoices") => downloadCsv(`${BASE}/export.csv?kind=${kind}`, `stayblz-${kind}.csv`, headers),
      exportXlsx: (kind: "payments" | "invoices" | "aging") => downloadCsv(`${BASE}/export.xlsx?kind=${kind}`, `stayblz-${kind}.xlsx`, headers),
      aging: () => get<AgingReportData>("/aging"),
      collections: (clientId = "") => get<CollectionBoard>(`/collections${clientId ? `?clientId=${encodeURIComponent(clientId)}` : ""}`),
      collectionDraft: (body: { clientId: string; tone: string }) => post<CollectionDraft>("/collections/draft", body),
      collectionSend: (body: { clientId: string; body: string; channel?: "email" | "sms"; confirm: true }) =>
        post<{ sent: boolean; delivered?: boolean; channel: string; deliveryNote?: string; sms: boolean }>("/collections/send", body),
      smsUsage: () => get<SmsUsage>("/sms/usage"),
      clientSms: (id: string) => get<ClientSms>(`/clients/${id}/sms`),
      sendClientSms: (id: string, body: string) => post<{ id: string; billedCents: number }>(`/clients/${id}/sms`, { body }),
      sendInvoiceSms: (id: string) => post<{ id: string; segments: number; billedCents: number; from: string }>(`/invoices/${id}/sms`, {}),
      collectionPromise: (body: { clientId: string; on: string; amountCents: number; note?: string }) => post<{ ok: true }>("/collections/promise", body),
      collectionNote: (body: { clientId: string; body: string }) => post<{ ok: true }>("/collections/note", body),
      collectionTask: (body: { clientId: string; on: string; body: string }) => post<{ ok: true }>("/collections/task", body),
      collectionAsk: (body: { question: string }) => post<{ answer: string }>("/collections/ask", body),
      collectionSettings: (body: CollectionSettings) => put<{ settings: CollectionSettings & { sms: boolean } }>("/collections/settings", body),
      annaStatus: () => get<AnnaStatus>("/assistant"),
      annaChat: (body: { message: string; threadId?: string | null }) => post<AnnaTurn>("/assistant/chat", body),
      annaConfirm: (id: string) => post<{ ok: true; kind: string; result: unknown }>(`/assistant/actions/${id}/confirm`, {}),
      annaCancel: (id: string) => post<{ ok: true }>(`/assistant/actions/${id}/cancel`, {}),
      quickbooksStatus: () => get<{ onlineConfigured?: boolean; connected?: boolean }>("/quickbooks/status"),
      quickbooksTemplate: () => downloadCsv(`${BASE}/quickbooks/template.csv`, "stayblz-invoice-template.csv", headers),
      quickbooksConnect: () => post<{ url: string }>("/quickbooks/connect", {}),
      quickbooksPreview: (body: {
        source: "qbo" | "desktop";
        filename?: string;
        body?: string;
        bodyBase64?: string;
        text?: string;
        mapping?: Record<string, string>;
      }) =>
        post<{
          batchId: string;
          summary: string;
          preview?: {
            clients?: unknown[];
            horses?: unknown[];
            invoices?: { number?: string; balanceCents?: number; totalCents?: number; status?: string }[];
            duplicates?: unknown[];
            skipped?: unknown[];
            headers?: unknown[];
            mapping?: Record<string, unknown>;
          };
          reconciliation?: {
            fileTotalCents?: number | null;
            importTotalCents?: number;
            skippedTotalCents?: number;
            matches?: boolean | null;
          };
          previewInvoices?: {
            clientName?: string;
            invoiceNumber?: string;
            issueDate?: string | null;
            dueDate?: string | null;
            openBalanceCents?: number;
            status?: string;
          }[];
        }>("/quickbooks/preview", body),
      quickbooksImport: (batchId: string) =>
        post<{ ok: true; alreadyImported: boolean; skipped?: string[]; conflicts?: string[] }>("/quickbooks/import", { batchId, confirm: true }),
      quickbooksUndo: (batchId: string) => post<{ ok: true }>("/quickbooks/undo", { batchId, confirm: true }),
      dayRates: () =>
        get<{
          explanation: string;
          rates: {
            day_rate_cents: number;
            layup_rate_cents: number | null;
            overrides?: { scope?: string; label?: string; rateCents?: number; rate_cents?: number }[];
          } | null;
        }>("/day-rates"),
      saveDayRates: (body: { dayRateCents: number; layupRateCents?: number | null }) => post("/day-rates", { ...body, confirm: true }),
      readPassThrough: (text: string) => post<{ summary: string; lines: { horseName: string; description: string; costCents: number; horseId: string | null }[] }>("/pass-through/read", { text }),
      savePassThrough: (body: Record<string, unknown>) => post<{ chargeId: string }>("/pass-through", { ...body, confirm: true }),
      lateFees: () => get<{ explanation: string }>("/late-fees"),
      saveLateFees: (body: Record<string, unknown>) => post("/late-fees", { ...body, confirm: true }),
      previewLateFees: () =>
        post<{ rows?: { invoiceId?: string; number?: string; clientName?: string; amountCents?: number; label?: string }[]; standingRule?: boolean }>("/late-fees/preview", {}),
      applyLateFees: (body: { acceptedAmountCents?: number; acceptedCount?: number; placement?: "separate" | "next_invoice" } = {}) =>
        post<{ created: unknown[] }>("/late-fees/apply", { confirm: true, ...body }),
      statement: (horseId: string, clientId = "") => get<HorseStatement>(`/statements/${horseId}${clientId ? `?clientId=${encodeURIComponent(clientId)}` : ""}`),
      previewPurse: (body: { horseId: string; earningsCents: number }) =>
        post<{ horseName: string; earningsCents: number; trainerCents: number; stakeCents: number; netCents: number; partners: { clientId: string; name: string; shareBps: number; netCents: number }[]; note: string }>("/purses/preview", body),
      savePurse: (body: { horseId: string; raceDate: string; track: string; earningsCents: number; creditBill: boolean }) =>
        post<{ id: string; credited: boolean; netCents: number }>("/purses", { ...body, confirm: true }),
      previewRaceRecap: (body: Record<string, unknown>) => post<{ note: string; startCostCents: number }>("/race-recaps/preview", body),
      saveRaceRecap: (body: Record<string, unknown>) => post<{ id: string; delivery?: { emailed: string[]; texted: string[]; skipped: string[] } }>("/race-recaps", { ...body, confirm: true }),
      careApprovals: () => get<{ thresholdCents: number; approvals: { id: string; horseName: string; category: string; description: string; costCents: number; status: string }[] }>("/care-approvals"),
      saveCareThreshold: (thresholdCents: number) => post<{ thresholdCents: number }>("/care-approvals/threshold", { thresholdCents, confirm: true }),
      approveCareBill: (approvalId: string) => post<{ chargeId: string }>(`/care-approvals/${approvalId}/approve`, { confirm: true }),
      collectionEvidence: (clientId: string) => get<{ clientName: string; risk: string; reason: string; balanceCents: number; invoices: { number: string | null; balanceCents: number; days: number }[]; activity: { kind: string; detail: string }[] }>(`/collections/evidence?clientId=${encodeURIComponent(clientId)}`),
    };
  }, [stableId]);
}

export const payLink = (token: string | null | undefined) => (token ? `${window.location.origin}/pay/${token}` : "");

/** Card and bank invoice payments work only after the processor has switched the stable on. */
export function paymentsReady(merchant: Merchant | null | undefined) {
  if (!merchant || merchant.status !== "active") return false;
  return merchant.charges_enabled !== false;
}
