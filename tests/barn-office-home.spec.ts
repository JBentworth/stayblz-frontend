import { expect, test, type Page, type Route } from "@playwright/test";

const emptyStable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const fullStable = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const member = { id: "m", username: "m", displayName: "Jason Berry", role: "member", email: "jason@example.test" };
const fees = {
  card: { bps: 299, fixed: 0, cap: 0 },
  bank: { bps: 100, fixed: 0, cap: 0 },
  keyed: { bps: 350, fixed: 0, cap: 0 },
  reader: { bps: 250, fixed: 0, cap: 0 },
};

const invoices = [
  { id: "inv-paid", number: "SQR-0005", status: "paid", clientId: "c-jason", billTo: { name: "Jason Berry" }, total: 1000, paid: 1000, due: 0, dueOn: "2026-12-26", issuedAt: "2026-12-26T12:00:00Z", paidAt: "2026-12-26T18:00:00Z", createdAt: "2026-12-26T12:00:00Z", inFlight: false },
  { id: "inv-d1", number: null, status: "draft", clientId: "c-saul", billTo: { name: "Saul Mendoza" }, total: 116000, paid: 0, due: 116000, dueOn: null, issuedAt: "2026-12-01T12:00:00Z", periodStart: "2026-12-01", periodEnd: "2026-12-31", createdAt: "2026-12-26T12:00:00Z", inFlight: false, lines: [{ id: "l1", category: "board", description: "Monthly board", quantity: 1, unit: 116000, shareBps: null, taxable: false, amount: 116000, horseId: null, horseName: "", serviceOn: "2026-12-01", chargeId: null }] },
  { id: "inv-d2", number: null, status: "draft", clientId: "c-saul", billTo: { name: "Saul Mendoza" }, total: 116000, paid: 0, due: 116000, dueOn: null, issuedAt: "2026-12-01T15:00:00Z", periodStart: "2026-12-01", periodEnd: "2026-12-31", createdAt: "2026-12-26T15:00:00Z", inFlight: false, lines: [{ id: "l2", category: "board", description: "Monthly board", quantity: 1, unit: 116000, shareBps: null, taxable: false, amount: 116000, horseId: null, horseName: "", serviceOn: "2026-12-01", chargeId: null }] },
  { id: "inv-d3", number: null, status: "draft", clientId: "c-walt", billTo: { name: "Walt Larsen" }, total: 47200, paid: 0, due: 47200, dueOn: null, issuedAt: null, createdAt: "2026-12-09T12:00:00Z", inFlight: false },
  { id: "inv-late-old", number: "SQR-0002", status: "open", clientId: "c-walt", billTo: { name: "Walt Larsen" }, total: 30000, paid: 0, due: 30000, dueOn: "2026-11-01", issuedAt: "2026-10-17T12:00:00Z", createdAt: "2026-10-17T12:00:00Z", inFlight: false },
  { id: "inv-late-new", number: "SQR-0001", status: "open", clientId: "c-chris", billTo: { name: "Chris Mitchel" }, total: 150000, paid: 0, due: 150000, dueOn: "2026-12-03", issuedAt: "2026-11-18T12:00:00Z", createdAt: "2026-11-18T12:00:00Z", inFlight: false },
];

async function signedIn(page: Page, kind: "empty" | "full") {
  const empty = kind === "empty";
  const stable = empty
    ? { id: emptyStable, name: "LG Racing / Supreme Q Racing", role: "owner" }
    : { id: fullStable, name: "Supreme Q Racing", role: "owner" };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ bankLink: true, barnAssistant: true, quickbooksImport: true });
    if (path === "/api/workspaces") return json({ stables: [stable] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: stable.name,
        settings: { mode: "live", payoutDelayDays: 2, fees },
        merchant: { status: "pending", charges_enabled: false },
        balance: { available: empty ? 0 : 960, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: empty
          ? { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 }
          : { drafts: 3, open: 2, openTotal: 180000, overdue: 2, overdueTotal: 180000, paid30: 1000 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: empty ? 0 : 3,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/invoices") {
      const status = url.searchParams.get("status") || "";
      const rows = empty
        ? []
        : invoices.filter((row) => {
            if (!status) return true;
            if (status === "overdue") return row.status === "open" && !!row.dueOn && row.dueOn < "2026-12-29";
            if (status === "open") return row.status === "open";
            return row.status === status;
          });
      return json({ invoices: rows, hasMore: false });
    }
    if (path === "/api/workspace/billing/clients") {
      return json({
        clients: empty
          ? []
          : [
              { id: "c-jason", name: "Jason Berry", email: "", phone: "", company: "", notes: "", archived: false },
              { id: "c-walt", name: "Walt Larsen", email: "", phone: "", company: "", notes: "", archived: false, owed: 30000, overdue: 30000 },
              { id: "c-chris", name: "Chris Mitchel", email: "", phone: "", company: "", notes: "", archived: false, owed: 150000, overdue: 150000 },
            ],
      });
    }
    if (path === "/api/workspace/billing/payments") return json({ payments: empty ? [] : [{ id: "p1", invoiceId: "inv-paid", amount: 1030, status: "succeeded", createdAt: "2026-12-26T18:00:00Z", refunded: 0, channel: "card", method: {} }] });
    if (path === "/api/workspace/billing/setup") return json({ merchant: { status: "pending" }, suggested: { legalName: stable.name, statementName: "BARN", invoicePrefix: "BR" } });
    if (path === "/api/workspace/billing/quickbooks/status") return json({ onlineConfigured: false });
    if (path === "/api/workspace/billing/bank/accounts") return json({ accounts: [], items: [], categories: [], horses: [], loginRequired: false });
    if (path === "/api/workspace/billing/bank/transactions") return json({ transactions: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    return json({});
  });
}

test("empty barn overview offers one first step and hides zero payout stats", async ({ page }) => {
  await signedIn(page, "empty");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Add your first client" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add a client" })).toHaveAttribute("href", "/workspace/billing/clients");
  await expect(page.getByText("Ready to pay out")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Bank & cash" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Move invoices over" }).first()).toHaveAttribute("href", "/workspace/billing/import");
  await page.getByRole("link", { name: "Move invoices over" }).first().click();
  await expect(page.getByRole("heading", { name: "Move over from QuickBooks or Google Sheets" })).toBeVisible();
});

test("populated overview leads with overdue money and oldest follow-up", async ({ page }) => {
  await signedIn(page, "full");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing");
  await expect(page.getByText("$1,800.00").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who owes you" })).toBeVisible();
  const names = await page.locator(".fd-clients strong").allTextContents();
  expect(names[0]).toBe("Walt Larsen");
  expect(names[1]).toBe("Chris Mitchel");
  await expect(page.getByRole("link", { name: /3 drafts not sent/ })).toHaveAttribute("href", "/workspace/billing/invoices?status=draft");
  await page.getByRole("link", { name: "See overdue invoices" }).click();
  await expect(page).toHaveURL(/status=overdue/);
  await expect(page.getByRole("button", { name: /Overdue/ })).toHaveAttribute("aria-pressed", "true");
});

test("invoice list keeps search, sort, and filters in the URL", async ({ page }) => {
  await signedIn(page, "full");
  await page.goto("/workspace/billing/invoices");
  await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /Drafts \(3\)/ })).toBeVisible();
  await page.getByRole("button", { name: /Drafts \(3\)/ }).click();
  await expect(page).toHaveURL(/status=draft/);
  await expect(page.getByRole("link", { name: "Draft · Saul Mendoza" }).first()).toBeVisible();
  await expect(page.getByText("Looks like a duplicate draft").first()).toBeVisible();
  await page.getByPlaceholder("Search client or invoice number").fill("Walt");
  await expect(page).toHaveURL(/q=Walt/);
  await expect(page.getByRole("link", { name: "Draft · Walt Larsen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Draft · Saul Mendoza" })).toHaveCount(0);
  await page.getByPlaceholder("Search client or invoice number").fill("nobody");
  await expect(page.getByText("No invoices match that search")).toBeVisible();
  await page.getByRole("button", { name: "Show all invoices" }).click();
  await page.getByLabel("Sort invoices").selectOption("client");
  await expect(page).toHaveURL(/sort=client/);
});

test("invoice list empty states stay specific", async ({ page }) => {
  await signedIn(page, "empty");
  await page.goto("/workspace/billing/invoices?status=overdue");
  await expect(page.getByText("Nothing overdue")).toBeVisible();
  await page.goto("/workspace/billing/invoices");
  await expect(page.getByText("No invoices yet")).toBeVisible();
});
