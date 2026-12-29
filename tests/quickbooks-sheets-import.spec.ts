import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const overview = {
  role: "owner",
  stableName: "Bishop Racing",
  settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: stable, status: "active", legal_name: "Bishop Racing LLC", business_type: "company", email: "office@bishop.test", phone: "", statement_name: "BISHOP", payout: { bankName: "Stayblz Test Bank", last4: "6789" }, invoice_prefix: "BR", next_number: 8, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: true },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 20000, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

const previewPayload = {
  batchId: "b1111111-1111-4111-8111-111111111111",
  summary: "I found 2 clients, 2 horses, $200.00 outstanding across 1 invoices. 2 unsupported rows were kept in the skipped list. 1 duplicate invoice numbers were left out of the open balance.",
  preview: {
    clients: [{ name: "Ada Archer" }, { name: "Bea Cole" }],
    horses: [{ name: "Golden Gate" }, { name: "Night Watch" }],
    invoices: [
      { number: "SB-1", clientName: "Ada Archer", horseName: "Golden Gate", issuedOn: "2026-12-01", dueOn: "2026-12-16", balanceCents: 20000, totalCents: 20000, status: "open" },
      { number: "SB-PAID", clientName: "Bea Cole", horseName: "Night Watch", balanceCents: 0, totalCents: 8000, status: "paid" },
    ],
    duplicates: ["SB-1"],
    skipped: ["Row 4: the invoice number is missing.", "Row 6: the amount could not be read."],
    headers: ["Invoice #", "Owner", "Horse", "Open Balance", "Status"],
    mapping: { invoiceNumber: "Invoice #", clientName: "Owner", horseName: "Horse", openBalance: "Open Balance", status: "Status" },
  },
};

const emptyMoneyPayload = {
  batchId: "b2222222-2222-4222-8222-222222222222",
  summary: "I found 0 clients, 0 horses, $0.00 outstanding across 0 invoices. 9 unsupported rows were kept in the skipped list.",
  preview: {
    clients: [],
    horses: [],
    invoices: [],
    duplicates: [],
    skipped: [
      "Row 6: the invoice number is missing.",
      "Row 7: the owner or client name is missing.",
      "Row 8: the owner or client name is missing.",
    ],
    headers: ["Date", "Transaction type", "Num", "Due date", "Open balance"],
    mapping: { issuedOn: "Date", invoiceNumber: "Num", dueOn: "Due date", openBalance: "Open balance" },
  },
};

async function openImport(
  page: Page,
  {
    onlineConfigured = false,
    status = 200 as number,
    preview = previewPayload as Record<string, unknown>,
    emptyBooks = false,
  } = {},
) {
  const seen = { preview: null as Record<string, unknown> | null, statusCalls: 0, importCalls: 0 };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, code = 200) => route.fulfill({ status: code, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return json({ user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } });
    }
    if (path === "/api/features") return json({ barnAssistant: true, quickbooksImport: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") return json(emptyBooks ? { ...overview, clients: 0, invoices: { ...overview.invoices, open: 0, openTotal: 0 } } : overview);
    if (path === "/api/workspace/billing/feature-consents") return json({ hasPaymentMethod: true, features: [] });
    if (path === "/api/workspace/billing/quickbooks/status") {
      seen.statusCalls += 1;
      if (status === 404) return json({ error: "Route not found.", code: "route_not_found" }, 404);
      return json({ onlineConfigured });
    }
    if (path === "/api/workspace/billing/quickbooks/preview") {
      seen.preview = req.postDataJSON() as Record<string, unknown>;
      return json(preview);
    }
    if (path === "/api/workspace/billing/quickbooks/import") {
      seen.importCalls += 1;
      return json({ ok: true, alreadyImported: false });
    }
    if (path === "/api/workspace/billing/quickbooks/template.csv") {
      return route.fulfill({
        status: 200,
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="stayblz-invoice-template.csv"' },
        body: "Invoice #,Owner,Horse,Invoice Date,Due Date,Service Period Start,Service Period End,Amount,Open Balance,Status,Memo\n",
      });
    }
    if (path.startsWith("/api/workspace/billing/")) return json({ invoices: [], clients: [], horses: [], charges: [], payments: [] });
    return json({});
  });
  await page.goto("/workspace/billing/import");
  await expect(page.getByRole("heading", { name: "Move over from QuickBooks or Google Sheets" })).toBeVisible({ timeout: 15000 });
  return seen;
}

async function chooseSheets(page: Page) {
  await page.getByRole("button", { name: "Google Sheets or Excel" }).click();
}

test("import has its own page, and the old #quickbooks link still opens it", async ({ page }) => {
  await openImport(page);
  await page.goto("/workspace/billing");
  await expect(page.getByRole("link", { name: "Move invoices over" })).toBeVisible();
  await page.goto("/workspace/billing#quickbooks");
  await expect(page).toHaveURL(/\/workspace\/billing\/import$/);
  await expect(page.getByRole("heading", { name: "Move over from QuickBooks or Google Sheets" })).toBeVisible({ timeout: 15000 });
});

test("empty invoices and clients offer the import", async ({ page }) => {
  await openImport(page, { emptyBooks: true });
  await page.goto("/workspace/billing/invoices");
  await expect(page.getByRole("link", { name: "Bring invoices over from QuickBooks or Google Sheets" })).toBeVisible();
  await page.goto("/workspace/billing/clients");
  await expect(page.getByRole("link", { name: "Bring clients and invoices over from QuickBooks or Google Sheets" })).toBeVisible();
});

test("QuickBooks Online copy names the reports and hides Connect", async ({ page }) => {
  await openImport(page, { onlineConfigured: true });
  const card = page.locator(".qb-import");
  await expect(card.getByRole("button", { name: "Connect QuickBooks Online" })).toHaveCount(0);
  await expect(card.getByText("Direct QuickBooks Online sync")).toHaveCount(0);
  await expect(card.getByText("Upload a QuickBooks Desktop export")).toHaveCount(0);
  await page.getByRole("button", { name: "QuickBooks Online" }).click();
  await expect(card.getByRole("heading", { name: "Export Open Invoices first" })).toBeVisible();
  await expect(card.getByText("Open Invoices", { exact: true })).toBeVisible();
  await expect(card.getByText("Customer Contact List", { exact: true })).toBeVisible();
  const openBox = await card.getByText("Open Invoices", { exact: true }).boundingBox();
  const contactBox = await card.getByText("Customer Contact List", { exact: true }).boundingBox();
  expect(openBox && contactBox && openBox.y < contactBox.y).toBeTruthy();
  await expect(card.getByText("Upload file")).toBeVisible();
  await expect(card.getByRole("button", { name: "Download CSV template" })).toHaveCount(0);
  await card.getByText("Use a Stayblz CSV template or paste rows").click();
  await expect(card.getByRole("button", { name: "Download CSV template" })).toBeVisible();
  await expect(card.locator(".bl-error")).toHaveCount(0);
});

test("Google Sheets paste calls preview with text", async ({ page }) => {
  const seen = await openImport(page, { onlineConfigured: false });
  await chooseSheets(page);
  const paste = "Invoice #\tOwner\tHorse\tOpen Balance\tStatus\nSB-1\tAda Archer\tGolden Gate\t200.00\tOpen";
  await page.getByLabel("Paste from Google Sheets or Excel").fill(paste);
  await page.getByRole("button", { name: "Preview pasted rows" }).click();
  await expect(page.getByRole("group", { name: "Confirm invoice import" })).toBeVisible();
  expect(seen.preview?.text).toBe(paste);
  expect(seen.preview?.filename).toBe("paste.tsv");
});

test("skipped and duplicate rows render clearly in preview", async ({ page }) => {
  await openImport(page, { onlineConfigured: false });
  await chooseSheets(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: "invoices.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Invoice #,Owner,Open Balance,Status\nSB-1,Ada Archer,200.00,Open\n"),
  });
  const card = page.locator(".qb-import");
  await expect(card.getByText("1 open invoice · $200.00")).toBeVisible();
  await expect(card.getByText("1 paid invoice")).toBeVisible();
  await expect(card.getByText("SB-1 · Ada Archer")).toBeVisible();
  await expect(card.getByText("Issued Dec 1, 2026")).toBeVisible();
  await expect(card.getByText("Due Dec 16, 2026")).toBeVisible();
  await expect(card.getByText("1 duplicate invoice number skipped")).toBeVisible();
  await expect(card.getByText("Duplicate invoice numbers left out of the open balance: SB-1.")).toBeVisible();
  await expect(card.getByText("2 rows need attention", { exact: true })).toBeVisible();
  await expect(card.getByText("Row 4: the invoice number is missing.")).toBeVisible();
  await expect(card.getByText("Row 6: the amount could not be read.")).toBeVisible();
  await expect(card.getByText("Fix columns")).toBeVisible();
  await expect(card.locator(".qb-mapping")).toHaveAttribute("open", "");
  await expect(card.getByRole("button", { name: "Confirm & import 2 invoices — no emails or texts will be sent" })).toBeVisible();
});

test("a file that would leave money out warns and keeps Confirm off", async ({ page }) => {
  const seen = await openImport(page, { preview: emptyMoneyPayload });
  await page.getByRole("button", { name: "QuickBooks Online" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "open-invoices.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Date,Transaction type,Num,Due date,Open balance\n12/01/2026,Invoice,1001,12/16/2026,1000.00\n12/02/2026,Invoice,1002,12/17/2026,1500.50\n"),
  });
  const card = page.locator(".qb-import");
  await expect(card.locator(".qb-money-warning")).toContainText("$2,500.50");
  await expect(card.getByText("The open balance Stayblz found matches the file.")).toHaveCount(0);
  await expect(card.getByText("The totals do not match. Some money would be left out.")).toHaveCount(0);
  await expect(card.getByText("No open invoices were found")).toHaveCount(1);
  await expect(card.locator(".qb-mapping")).not.toHaveAttribute("open", "");
  await expect(card.getByRole("button", { name: "Choose another file" })).toBeVisible();
  await expect(card.getByRole("button", { name: /Confirm & import/ })).toHaveCount(0);
  expect(seen.importCalls).toBe(0);
  mkdirSync(ART, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await card.locator(".qb-money-warning").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ART}/quickbooks-import-desktop-warning.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await card.locator(".qb-money-warning").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ART}/quickbooks-import-phone-warning.png` });
});

test("preview lists invoices on desktop and phone", async ({ page }) => {
  mkdirSync(ART, { recursive: true });
  await openImport(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: "QuickBooks Online" }).click();
  await expect(page.getByRole("heading", { name: "Export Open Invoices first" })).toBeVisible();
  await page.screenshot({ path: `${ART}/quickbooks-import-desktop-guide.png` });
  await page.locator('input[type="file"]').setInputFiles({
    name: "invoices.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Invoice #,Owner,Open Balance,Status\nSB-1,Ada Archer,200.00,Open\n"),
  });
  await expect(page.getByText("SB-1 · Ada Archer")).toBeVisible();
  await page.getByRole("heading", { name: "Invoices in this preview" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ART}/quickbooks-import-desktop-preview.png` });
  await page.getByRole("button", { name: "Confirm & import 2 invoices — no emails or texts will be sent" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ART}/quickbooks-import-desktop-confirm.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("heading", { name: "Invoices in this preview" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Confirm & import 2 invoices — no emails or texts will be sent" })).toBeVisible();
  await page.screenshot({ path: `${ART}/quickbooks-import-phone-preview.png` });
  await page.getByRole("button", { name: "Confirm & import 2 invoices — no emails or texts will be sent" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ART}/quickbooks-import-phone-confirm.png` });
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("heading", { name: "Where are you coming from?" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ART}/quickbooks-import-phone-guide.png` });
});

const paymentOnlyPayload = {
  batchId: "b3333333-3333-4333-8333-333333333333",
  summary: "I found 1 clients, 0 horses, $0.00 outstanding across 0 invoices. 1 unsupported rows were kept in the skipped list.",
  preview: {
    clients: [{ name: "ZZ Test Client One" }],
    horses: [],
    invoices: [],
    duplicates: [],
    skipped: ["Row 6: payment TEST-9100 for ZZ Test Client One was left out of the invoice import."],
    headers: ["Date", "Transaction type", "Num", "Due date", "Open balance"],
    mapping: { issuedOn: "Date", invoiceNumber: "Num", dueOn: "Due date", openBalance: "Open balance" },
  },
  reconciliation: { fileTotalCents: 10000, importTotalCents: 0, skippedTotalCents: 10000, matches: true },
};

const contactPayload = {
  batchId: "b4444444-4444-4444-8444-444444444444",
  summary: "I found 1 clients, 0 horses, $0.00 outstanding across 0 invoices.",
  preview: {
    clients: [{ name: "Ada Archer" }],
    horses: [],
    invoices: [],
    duplicates: [],
    skipped: [],
    headers: ["Customer", "Email", "Phone"],
    mapping: { clientName: "Customer", email: "Email", phone: "Phone" },
  },
};

const cleanInvoicePayload = {
  batchId: "b5555555-5555-4555-8555-555555555555",
  summary: "I found 2 clients, 0 horses, $2,500.50 outstanding across 3 invoices.",
  preview: {
    clients: [{ name: "ZZ Test Client One" }, { name: "ZZ Test Client Two" }],
    horses: [],
    invoices: [
      { number: "TEST-9001", clientName: "ZZ Test Client One", issuedOn: "2026-11-01", dueOn: "2026-12-01", balanceCents: 125000, totalCents: 125000, status: "open" },
      { number: "TEST-9002", clientName: "ZZ Test Client One", issuedOn: "2026-12-01", dueOn: "2026-12-31", balanceCents: 80000, totalCents: 80000, status: "open" },
      { number: "TEST-9003", clientName: "ZZ Test Client Two", issuedOn: "2026-11-15", dueOn: "2026-12-15", balanceCents: 45050, totalCents: 45050, status: "open" },
    ],
    duplicates: [],
    skipped: [],
    headers: ["Date", "Transaction type", "Num", "Due date", "Open balance"],
    mapping: { issuedOn: "Date", invoiceNumber: "Num", dueOn: "Due date", openBalance: "Open balance" },
  },
};

test("a payment-only invoice report shows one warning and asks for another file", async ({ page }) => {
  await openImport(page, { preview: paymentOnlyPayload });
  await page.getByRole("button", { name: "QuickBooks Online" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "sample-nothing.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`Sample Test Barn,,,,,
Open Invoices Report,,,,,
,,,,,
,Date,Transaction type,Num,Due date,Open balance
ZZ Test Client One,,,,,
,11/01/2026,Payment,TEST-9100,,100.00
Total for ZZ Test Client One,,,,,$100.00
TOTAL,,,,,$100.00
`),
  });
  const card = page.locator(".qb-import");
  await expect(card.locator(".qb-money-warning")).toContainText("payments or credits");
  await expect(card.locator(".qb-money-warning")).not.toContainText("still owed");
  await expect(card.getByText("The open balance Stayblz found matches the file.")).toHaveCount(0);
  await expect(card.getByText("1 client")).toHaveCount(0);
  await expect(card.getByText("No open invoices were found")).toHaveCount(1);
  await expect(card.getByRole("button", { name: "Confirm & import clients — no emails or texts will be sent" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Choose another file" })).toBeVisible();
  await expect(card.locator(".qb-mapping")).not.toHaveAttribute("open", "");
  mkdirSync(ART, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await card.locator(".qb-preview").screenshot({ path: `${ART}/quickbooks-import-desktop-payment.png` });
  await page.setViewportSize({ width: 390, height: 1200 });
  await card.locator(".qb-preview").screenshot({ path: `${ART}/quickbooks-import-phone-payment.png` });
});

test("a customer contact list still offers Confirm and import clients", async ({ page }) => {
  await openImport(page, { preview: contactPayload });
  await chooseSheets(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: "contacts.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Customer,Email,Phone\nAda Archer,ada@example.test,555-0100\n"),
  });
  const card = page.locator(".qb-import");
  await expect(card.getByRole("button", { name: "Confirm & import clients — no emails or texts will be sent" })).toBeEnabled();
  await expect(card.getByRole("button", { name: "Choose another file" })).toHaveCount(0);
});

test("a clean invoice preview keeps Fix columns closed", async ({ page }) => {
  await openImport(page, { preview: cleanInvoicePayload });
  await page.getByRole("button", { name: "QuickBooks Online" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "sample-open-invoices.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`Sample Test Barn,,,,
Open Invoices Report,,,,
,,,,
,Date,Transaction type,Num,Due date,Open balance
ZZ Test Client One,,,,,
,11/01/2026,Invoice,TEST-9001,12/01/2026,"1,250.00"
,12/01/2026,Invoice,TEST-9002,12/31/2026,800.00
Total for ZZ Test Client One,,,,,"$2,050.00"
ZZ Test Client Two,,,,,
,11/15/2026,Invoice,TEST-9003,12/15/2026,450.50
Total for ZZ Test Client Two,,,,,$450.50
TOTAL,,,,,"$2,500.50"
`),
  });
  const card = page.locator(".qb-import");
  await expect(card.getByText("3 open invoices · $2,500.50 · 2 clients")).toBeVisible();
  await expect(card.getByText("The open balance Stayblz found matches the file.")).toBeVisible();
  await expect(card.getByText("Issued Nov 1, 2026")).toBeVisible();
  await expect(card.locator(".qb-mapping")).not.toHaveAttribute("open", "");
  await expect(card.getByRole("button", { name: "Confirm & import 3 invoices — no emails or texts will be sent" })).toBeVisible();
  const headerBox = await page.locator(".gx-header").boundingBox();
  const summaryBox = await card.getByText("3 open invoices · $2,500.50 · 2 clients").boundingBox();
  expect(headerBox && summaryBox && summaryBox.y >= headerBox.y + headerBox.height).toBeTruthy();
  mkdirSync(ART, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await card.locator(".qb-preview").screenshot({ path: `${ART}/clean-preview-desktop.png` });
  await page.setViewportSize({ width: 390, height: 1200 });
  await card.locator(".qb-preview").screenshot({ path: `${ART}/clean-preview-phone.png` });
});

test("empty barn overview puts Move invoices over first", async ({ page }) => {
  await openImport(page, { emptyBooks: true });
  await page.goto("/workspace/billing");
  const entry = page.getByRole("heading", { name: "Coming from QuickBooks or Google Sheets?" });
  const glance = page.getByRole("heading", { name: "Bank & cash" });
  await expect(entry).toBeVisible();
  await expect(glance).toBeVisible();
  const entryBox = await entry.boundingBox();
  const glanceBox = await glance.boundingBox();
  expect(entryBox && glanceBox && entryBox.y < glanceBox.y).toBeTruthy();
});

test("import page does not flash Overview while features are still loading", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.features.last", JSON.stringify({ barnAssistant: true, quickbooksImport: false }));
  });
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, code = 200) => route.fulfill({ status: code, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return json({ user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } });
    }
    if (path === "/api/features") {
      await new Promise((resolve) => setTimeout(resolve, 800));
      return json({ barnAssistant: true, quickbooksImport: true });
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") return json(overview);
    if (path === "/api/workspace/billing/feature-consents") return json({ hasPaymentMethod: true, features: [] });
    if (path.startsWith("/api/workspace/billing/")) return json({ invoices: [], clients: [], horses: [], charges: [], payments: [] });
    return json({});
  });
  await page.goto("/workspace/billing/import");
  await expect(page.getByRole("heading", { name: "Bank & cash" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Move over from QuickBooks or Google Sheets" })).toBeVisible({ timeout: 10000 });
  await expect(page).toHaveURL(/\/workspace\/billing\/import$/);
  await expect(page.getByRole("heading", { name: "Bank & cash" })).toHaveCount(0);
});
