import { expect, test, type Page, type Route } from "@playwright/test";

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
      { number: "SB-1", clientName: "Ada Archer", horseName: "Golden Gate", balanceCents: 20000, totalCents: 20000, status: "open" },
      { number: "SB-PAID", clientName: "Bea Cole", horseName: "Night Watch", balanceCents: 0, totalCents: 8000, status: "paid" },
    ],
    duplicates: ["SB-1"],
    skipped: ["Row 4: the invoice number is missing.", "Row 6: the amount could not be read."],
    headers: ["Invoice #", "Owner", "Horse", "Open Balance", "Status"],
    mapping: { invoiceNumber: "Invoice #", clientName: "Owner", horseName: "Horse", openBalance: "Open Balance", status: "Status" },
  },
};

async function openImport(page: Page, { onlineConfigured = false, status = 200 as number } = {}) {
  const seen = { preview: null as Record<string, unknown> | null, statusCalls: 0 };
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
    if (path === "/api/workspace/billing/overview") return json(overview);
    if (path === "/api/workspace/billing/feature-consents") return json({ hasPaymentMethod: true, features: [] });
    if (path === "/api/workspace/billing/quickbooks/status") {
      seen.statusCalls += 1;
      if (status === 404) return json({ error: "Route not found.", code: "route_not_found" }, 404);
      return json({ onlineConfigured });
    }
    if (path === "/api/workspace/billing/quickbooks/preview") {
      seen.preview = req.postDataJSON() as Record<string, unknown>;
      return json(previewPayload);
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
  await page.goto("/workspace/billing");
  await page.getByText("Setup checklist", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Move over from QuickBooks or Google Sheets" })).toBeVisible();
  return seen;
}

test("onlineConfigured false hides QuickBooks Online connect without a red error", async ({ page }) => {
  await openImport(page, { onlineConfigured: false });
  const card = page.locator(".qb-import");
  await expect(card.getByRole("button", { name: "Connect QuickBooks Online" })).toHaveCount(0);
  await expect(card.getByText("Upload file")).toBeVisible();
  await expect(card.getByRole("button", { name: "Download CSV template" })).toBeVisible();
  await expect(card.getByLabel("Paste from Google Sheets or Excel")).toBeVisible();
  await expect(card.getByText("File upload and Google Sheets paste work right now.")).toBeVisible();
  await expect(card.locator(".bl-error")).toHaveCount(0);
  await expect(page.getByText("QuickBooks isn't set up on this server yet.")).toHaveCount(0);
});

test("a missing status route hides Connect and still allows file import", async ({ page }) => {
  await openImport(page, { status: 404 });
  const card = page.locator(".qb-import");
  await expect(card.getByRole("button", { name: "Connect QuickBooks Online" })).toHaveCount(0);
  await expect(card.locator(".bl-error")).toHaveCount(0);
  await expect(page.getByText("QuickBooks isn't set up on this server yet.")).toHaveCount(0);
  await expect(card.getByText("Upload file")).toBeVisible();
});

test("Google Sheets paste calls preview with text", async ({ page }) => {
  const seen = await openImport(page, { onlineConfigured: false });
  const paste = "Invoice #\tOwner\tHorse\tOpen Balance\tStatus\nSB-1\tAda Archer\tGolden Gate\t200.00\tOpen";
  await page.getByLabel("Paste from Google Sheets or Excel").fill(paste);
  await page.getByRole("button", { name: "Preview pasted rows" }).click();
  await expect(page.getByRole("group", { name: "Confirm invoice import" })).toBeVisible();
  expect(seen.preview?.text).toBe(paste);
  expect(seen.preview?.filename).toBe("paste.tsv");
});

test("skipped and duplicate rows render clearly in preview", async ({ page }) => {
  await openImport(page, { onlineConfigured: false });
  await page.locator('input[type="file"]').setInputFiles({
    name: "invoices.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Invoice #,Owner,Open Balance,Status\nSB-1,Ada Archer,200.00,Open\n"),
  });
  const card = page.locator(".qb-import");
  await expect(card.getByText("Open invoices to import")).toBeVisible();
  await expect(card.getByText("1 · $200.00 open balance")).toBeVisible();
  await expect(card.getByText("Paid history rows")).toBeVisible();
  await expect(card.getByText("Duplicate invoice numbers skipped")).toBeVisible();
  await expect(card.getByText("Duplicate invoice numbers left out of the open balance: SB-1.")).toBeVisible();
  await expect(card.getByText("Needs attention / skipped rows (2)")).toBeVisible();
  await expect(card.getByText("Row 4: the invoice number is missing.")).toBeVisible();
  await expect(card.getByText("Row 6: the amount could not be read.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Confirm & import 2 invoices — no emails or texts will be sent" })).toBeVisible();
});

test("onlineConfigured true shows Connect QuickBooks Online", async ({ page }) => {
  await openImport(page, { onlineConfigured: true });
  await expect(page.locator(".qb-import").getByRole("button", { name: "Connect QuickBooks Online" })).toBeVisible();
  await expect(page.getByText("QuickBooks isn't set up on this server yet.")).toHaveCount(0);
});
