import assert from "node:assert/strict";
import { test } from "node:test";
import { followUpRows, isBrandNewBarn, needsFirstInvoice } from "../src/components/billing/stable/barnOfficeHome.ts";
import {
  duplicateDraftIds,
  emptyInvoiceCopy,
  invoiceTitle,
  matchesInvoiceSearch,
  parseInvoiceFilter,
  parseInvoiceSort,
  sortInvoices,
} from "../src/components/billing/stable/invoiceList.ts";
import type { Invoice } from "../src/components/billing/billingApi.ts";
import type { StableOverviewData } from "../src/components/billing/stable/stableBillingApi.ts";

const overview = (over: Partial<StableOverviewData> = {}): StableOverviewData => ({
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } }, payoutDelayDays: 2 },
  merchant: null,
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 0,
  recentPayments: [],
  ...over,
});

const invoice = (over: Partial<Invoice>): Invoice =>
  ({
    id: "i1",
    number: "SQR-0001",
    issuer: "stable",
    kind: "stable",
    status: "open",
    stableId: "s",
    stableName: "Barn",
    from: null,
    billTo: { name: "Saul Mendoza" },
    clientId: "c-saul",
    subtotal: 1000,
    discount: 0,
    couponCode: null,
    taxRateBps: 0,
    tax: 0,
    total: 1000,
    paid: 0,
    refunded: 0,
    due: 1000,
    allowCard: true,
    allowBank: true,
    memo: "",
    dueOn: "2026-12-01",
    issuedAt: "2026-11-01T12:00:00Z",
    paidAt: null,
    voidedAt: null,
    periodStart: null,
    periodEnd: null,
    inFlight: false,
    createdAt: "2026-11-01T12:00:00Z",
    ...over,
  }) as Invoice;

test("a barn with no clients or invoices is brand new", () => {
  assert.equal(isBrandNewBarn(overview()), true);
  assert.equal(isBrandNewBarn(overview({ clients: 2 })), false);
  assert.equal(needsFirstInvoice(overview({ clients: 2 })), true);
  assert.equal(needsFirstInvoice(overview({ clients: 2, invoices: { drafts: 1, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 } })), false);
});

test("follow-up rows put the oldest overdue client first", () => {
  const rows = followUpRows(
    [
      invoice({ id: "late-new", clientId: "c-chris", billTo: { name: "Chris Mitchel" }, due: 150000, dueOn: "2026-12-03" }),
      invoice({ id: "late-old", clientId: "c-walt", billTo: { name: "Walt Larsen" }, due: 30000, dueOn: "2026-11-01" }),
      invoice({ id: "open", clientId: "c-jason", billTo: { name: "Jason Berry" }, due: 1000, dueOn: "2027-01-15" }),
      invoice({ id: "draft", status: "draft", number: null, due: 5000 }),
    ],
    [],
    "2026-12-29",
  );
  assert.deepEqual(rows.map((row) => row.name), ["Walt Larsen", "Chris Mitchel", "Jason Berry"]);
  assert.equal(rows[0].days, 58);
});

test("invoice list helpers name drafts, flag duplicates, and keep URL filters", () => {
  assert.equal(parseInvoiceFilter("draft"), "draft");
  assert.equal(parseInvoiceFilter("nope"), "");
  assert.equal(parseInvoiceSort(null, "overdue"), "due");
  assert.equal(invoiceTitle(invoice({ number: null, status: "draft", billTo: { name: "Walt Larsen" } })), "Draft · Walt Larsen");
  const board = [{ id: "l1", category: "board", description: "Monthly board", quantity: 1, unit: 116000, shareBps: null, taxable: false, amount: 116000, horseId: null, horseName: "", serviceOn: "2026-12-01", chargeId: null }];
  const drafts = [
    invoice({ id: "d1", number: null, status: "draft", total: 116000, issuedAt: "2026-12-01T12:00:00Z", createdAt: "2026-12-26T12:00:00Z", lines: board }),
    invoice({ id: "d2", number: null, status: "draft", total: 116000, issuedAt: "2026-12-01T18:00:00Z", createdAt: "2026-12-26T18:00:00Z", lines: board }),
    invoice({ id: "d3", number: null, status: "draft", clientId: "c-walt", billTo: { name: "Walt Larsen" }, total: 47200, createdAt: "2026-12-09T12:00:00Z" }),
  ];
  assert.deepEqual([...duplicateDraftIds(drafts)].sort(), ["d1", "d2"]);
  const imported = [
    invoice({ id: "qb-1068", number: "1068", status: "draft", clientId: "c-glade", billTo: { name: "Glade Vantassel" }, total: 85000, issuedAt: "2026-08-01T12:00:00Z", periodStart: "2026-08-01", periodEnd: "2026-08-31", createdAt: "2026-12-26T12:00:00Z", lines: [{ ...board[0], description: "Board — August", unit: 85000, amount: 85000, horseName: "Glade" }] }),
    invoice({ id: "qb-1069", number: "1069", status: "draft", clientId: "c-glade", billTo: { name: "Glade Vantassel" }, total: 85000, issuedAt: "2026-11-01T12:00:00Z", periodStart: "2026-11-01", periodEnd: "2026-11-30", createdAt: "2026-12-26T12:00:00Z", lines: [{ ...board[0], description: "Board — November", unit: 85000, amount: 85000, horseName: "Other horse" }] }),
    invoice({ id: "qb-month", number: "1102", status: "draft", clientId: "c-glade", billTo: { name: "Glade Vantassel" }, total: 85000, issuedAt: "2026-09-01T12:00:00Z", periodStart: "2026-09-01", periodEnd: "2026-09-30", createdAt: "2026-12-26T12:00:00Z", lines: [{ ...board[0], description: "Board — August", unit: 85000, amount: 85000 }] }),
  ];
  assert.deepEqual([...duplicateDraftIds(imported)], []);
  assert.equal(matchesInvoiceSearch(drafts[2], "walt"), true);
  assert.equal(sortInvoices(drafts, "client")[0].billTo?.name, "Saul Mendoza");
  assert.equal(emptyInvoiceCopy("overdue", "").title, "Nothing overdue");
  assert.equal(emptyInvoiceCopy("", "zzz").title, "No invoices match that search");
});
