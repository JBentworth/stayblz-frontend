import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const aging = {
  asOf: "2027-01-01",
  timeZone: "America/Denver",
  outstandingCents: 125000,
  invoiceCount: 3,
  clientCount: 2,
  buckets: { current: 25000, d1_30: 0, d31_60: 0, d61_90: 0, d90: 100000 },
  clients: [
    {
      clientId: "cy",
      clientName: "Cy Hart",
      outstandingCents: 100000,
      oldestDays: 95,
      invoiceCount: 1,
      buckets: { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 100000 },
      invoices: [
        {
          id: "inv-old",
          number: "BR-0008",
          dueOn: "2026-09-28",
          daysOverdue: 95,
          bucket: "d90",
          bucketLabel: "90+",
          balanceCents: 100000,
          totalCents: 100000,
          paidCents: 0,
          status: "open",
        },
      ],
    },
    {
      clientId: "ada",
      clientName: "Ada Owens",
      outstandingCents: 25000,
      oldestDays: 0,
      invoiceCount: 2,
      buckets: { current: 25000, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0 },
      invoices: [
        {
          id: "inv-now",
          number: "BR-0011",
          dueOn: "2027-01-10",
          daysOverdue: 0,
          bucket: "current",
          bucketLabel: "Current",
          balanceCents: 15000,
          totalCents: 15000,
          paidCents: 0,
          status: "open",
        },
        {
          id: "inv-soon",
          number: "BR-0012",
          dueOn: "2027-01-04",
          daysOverdue: 0,
          bucket: "current",
          bucketLabel: "Current",
          balanceCents: 10000,
          totalCents: 10000,
          paidCents: 0,
          status: "open",
        },
      ],
    },
  ],
};

const overview = {
  role: "owner",
  stableName: "Bishop Racing",
  settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
  merchant: null,
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 3, openTotal: 125000, overdue: 1, overdueTotal: 100000, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 2,
  recentPayments: [],
};

async function signedIn(page: Page, role: "owner" | "member" = "owner") {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.sessionHint", "in");
  });
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Barn Owner", role: "member", email: "m@example.test", emailVerified: true } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { barnAssistant: false, aiCollections: false, bankLink: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role }] } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: { ...overview, role } });
    if (path === "/api/workspace/billing/aging") return route.fulfill({ json: aging });
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path === "/api/workspace/billing/setup") {
      return route.fulfill({
        json: {
          merchant: { status: "active", payouts_enabled: true, legal_name: "Bishop Racing", business_type: "company", email: "", phone: "", statement_name: "BISHOP", payout: {}, invoice_prefix: "BR", next_number: 1, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: true },
          suggested: { legalName: "Bishop Racing", statementName: "BISHOP", invoicePrefix: "BR" },
        },
      });
    }
    if (path === "/api/workspace/billing/export.csv" || path === "/api/workspace/billing/export.xlsx") {
      const kind = url.searchParams.get("kind") ?? "payments";
      const xlsx = path.endsWith(".xlsx");
      return route.fulfill({
        status: 200,
        headers: {
          "content-type": xlsx ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv",
          "content-disposition": `attachment; filename="Bishop-Racing-${kind}-2027-01-01.${xlsx ? "xlsx" : "csv"}"`,
        },
        body: xlsx ? "PK\u0003\u0004xlsx" : "Date,Invoice\n",
      });
    }
    if (path === "/api/workspace/billing/bank/export.csv" || path === "/api/workspace/billing/bank/export.xlsx") {
      return route.fulfill({
        status: 200,
        headers: { "content-disposition": `attachment; filename="Bishop-Racing-bank-2027-01-01.${path.endsWith("xlsx") ? "xlsx" : "csv"}"` },
        body: "ok",
      });
    }
    if (path.startsWith("/api/workspace/billing/bank")) return route.fulfill({ json: { items: [], accounts: [], transactions: [], horses: [], categories: [] } });
    return route.fulfill({ status: 200, json: {} });
  });
}

test("Aging report shows buckets, oldest clients first, and invoice detail", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workspace/billing/aging");
  await expect(page.getByRole("heading", { name: "Aging", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who owes you" })).toBeVisible();
  await expect(page.getByText("$1,250.00")).toBeVisible();
  await expect(page.getByRole("list", { name: "Aging buckets" }).getByText("90+")).toBeVisible();
  await expect(page.getByRole("list", { name: "Aging buckets" }).getByText("$1,000.00")).toBeVisible();
  const names = page.locator(".ag-client strong");
  await expect(names.nth(0)).toHaveText("Cy Hart");
  await expect(names.nth(1)).toHaveText("Ada Owens");
  await expect(page.getByRole("button", { name: "Excel" })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/aging-desktop.png" });
  await page.getByRole("button", { name: /Cy Hart/ }).click();
  await expect(page.getByRole("link", { name: /BR-0008/ })).toBeVisible();
  await expect(page.getByText("95 days late").first()).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/aging-detail-desktop.png" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing/aging");
  await expect(page.getByRole("heading", { name: "Who owes you" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Cy Hart/ })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "/opt/cursor/artifacts/aging-390.png" });
  await page.getByRole("button", { name: /Cy Hart/ }).click();
  await expect(page.getByRole("link", { name: /BR-0008/ })).toBeVisible();
  await page.getByRole("link", { name: /BR-0008/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/opt/cursor/artifacts/aging-detail-390.png" });
});

test("Excel sits next to Barn Office CSV downloads", async ({ page }) => {
  await signedIn(page);
  await page.goto("/workspace/billing/invoices");
  await expect(page.getByRole("button", { name: "Export (CSV)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Excel" })).toBeVisible();
  const invoiceDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Excel" }).click();
  expect((await invoiceDownload).suggestedFilename()).toMatch(/invoices.*\.xlsx$/);

  await page.goto("/workspace/billing/settings");
  await expect(page.getByRole("button", { name: "Payments (CSV)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Payments (Excel)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Invoices (CSV)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Invoices (Excel)" })).toBeVisible();

  await page.goto("/workspace/billing/aging");
  const agingDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Excel" }).click();
  expect((await agingDownload).suggestedFilename()).toMatch(/aging.*\.xlsx$/);
});

test("Aging stays inside Barn Office for owners and managers", async ({ page }) => {
  await signedIn(page, "member");
  await page.goto("/workspace/billing/aging");
  await expect(page.getByText(/owner and managers/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who owes you" })).toHaveCount(0);
});
