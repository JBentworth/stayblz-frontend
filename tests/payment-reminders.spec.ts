import { expect, test, type Page, type Route } from "@playwright/test";
import { mkdirSync } from "node:fs";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ARTIFACTS = "/opt/cursor/artifacts";

const draft = {
  id: "r1111111-1111-4111-8111-111111111111",
  clientId: "ada",
  clientName: "Ada Owens",
  invoiceIds: ["i1"],
  tone: "firm",
  channel: "email",
  subject: "$1,000.00 open",
  body: "Ada Owens — This balance is still open.\n$1,000.00 is still open.",
  status: "pending",
  usedModel: true,
  createdAt: "2026-12-30T12:00:00Z",
};

async function mockBarn(page: Page) {
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Barn Owner", role: "member", email: "owner@example.test" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { aiPaymentReminders: true, sms: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({
        json: {
          role: "owner",
          stableName: "Bishop Racing",
          settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
          merchant: null,
          balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
          invoices: { drafts: 0, open: 1, openTotal: 100000, overdue: 1, overdueTotal: 100000, paid30: 0 },
          charges: { unbilled: 0, unbilledTotal: 0 },
          clients: 1,
          recentPayments: [],
        },
      });
    }
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path === "/api/workspace/billing/reminders") {
      return route.fulfill({
        json: {
          settings: { enabled: true, defaultTone: "firm", cadenceDays: [-3, 0, 7, 14, 30], quietStartHour: 20, quietEndHour: 8 },
          drafts: [draft],
          sms: true,
        },
      });
    }
    return route.fulfill({ status: 200, json: {} });
  });
}

async function shot(page: Page, name: string) {
  mkdirSync(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage: true, animations: "disabled" });
}

test("barn reminders wait for review at 390 and 1280", async ({ page }) => {
  await mockBarn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing/invoices?reminders=1");
  await expect(page.getByRole("heading", { name: "Review before anything is sent" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Suggestions on" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Default tone" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Schedule" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Due date" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ada Owens" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Review and send" })).toBeVisible();
  await shot(page, "payment-reminders-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("button", { name: "Reminders", exact: true })).toBeVisible();
  await shot(page, "payment-reminders-1280");
});
