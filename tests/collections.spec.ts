import { test, expect, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const board = {
  summary: { outstandingCents: 125000, clients: 2, attention: 1, sentence: "You're owed $1,250.00 across 2 clients; 1 needs attention" },
  aging: { current: 25000, d1_30: 0, d31_60: 100000, d61_90: 0, d90: 0 },
  trend: "Up $100.00 from last week",
  chase: [
    {
      clientId: "ada",
      clientName: "Ada Owens",
      balanceCents: 100000,
      days: 46,
      risk: "at_risk",
      reason: "A balance is 46 days past due.",
      numbers: ["BR-0008"],
      imported: false,
      held: false,
    },
  ],
  activity: [],
  settings: {
    enabled: false,
    includeImported: false,
    includeHeld: false,
    cadenceDays: [-3, 0, 7, 14, 30],
    quietStartHour: 20,
    quietEndHour: 8,
    sms: false,
  },
  digest: "You're owed $1,250.00 across 2 clients; 1 needs attention",
};

async function openCollections(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { aiCollections: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "manager" }] } });
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({
        json: {
          role: "manager",
          stableName: "Bishop Racing",
          settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
          merchant: null,
          balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
          invoices: { drafts: 0, open: 1, openTotal: 125000, overdue: 1, overdueTotal: 100000, paid30: 0 },
          charges: { unbilled: 0, unbilledTotal: 0 },
          clients: 2,
          recentPayments: [],
        },
      });
    }
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path === "/api/workspace/billing/collections/draft") {
      return route.fulfill({
        json: {
          subject: "$1,000.00 open",
          body: "Ada Owens — This balance is still open.\n$1,000.00 is still open.\nBR-0008 · due 2026-11-01 · $1,000.00. Pay: /pay/abc",
          channel: "email",
          sms: false,
          clientId: "ada",
        },
      });
    }
    if (path === "/api/workspace/billing/collections/settings") return route.fulfill({ json: { settings: { ...board.settings, enabled: true } } });
    if (path === "/api/workspace/billing/collections") return route.fulfill({ json: board });
    if (path === "/api/workspace/billing/clients/ada") {
      return route.fulfill({ json: { client: { id: "ada", name: "Ada Owens", email: "ada@example.test", phone: "801-555-0100", company: "", notes: "", archived: false }, horses: [], invoices: [], charges: [], totals: { billed: 0, paid: 0, owed: 0, overdue: 0, lastPaidAt: null } } });
    }
    if (path === "/api/workspace/billing/collections/send") {
      return route.fulfill({ json: { sent: true, delivered: true, channel: "email", deliveryNote: "Reminder emailed to the client.", sms: false } });
    }
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto("/workspace/billing/invoices");
  await page.getByRole("button", { name: "Collections" }).click();
  await expect(page.getByRole("heading", { name: /You're owed \$1,250\.00/ })).toBeVisible();
}

test("Collections shows aging, a mocked reminder, and autopilot", async ({ page }) => {
  test.setTimeout(60_000);
  await openCollections(page);
  await expect(page.getByText("A balance is 46 days past due.")).toBeVisible();
  await page.getByRole("button", { name: "Draft reminder" }).click();
  await expect(page.getByRole("heading", { name: "Review before sending" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/\$1,000\.00/);
  await expect(page.getByRole("heading", { name: "Autopilot" })).toBeVisible();
  async function show(name: string | RegExp) {
    await page.getByRole("heading", { name }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await show(/You're owed/);
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-desktop.png" });
  await show("Review before sending");
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-draft-desktop.png" });
  await show("Autopilot");
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await show(/You're owed/);
  await expect(page.getByRole("heading", { name: "Aging" })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-390.png" });
  await show("Review before sending");
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-draft-390.png" });
  await show("Autopilot");
  await expect(page.getByRole("button", { name: "Autopilot off" })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-390.png" });
});

test("Autopilot asks an owner before automatic emails after the migration", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Barn Owner", role: "member", email: "owner@example.test" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { aiCollections: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({
        json: {
          role: "owner",
          stableName: "Bishop Racing",
          settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
          merchant: null,
          balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
          invoices: { drafts: 0, open: 1, openTotal: 125000, overdue: 1, overdueTotal: 100000, paid30: 0 },
          charges: { unbilled: 0, unbilledTotal: 0 },
          clients: 2,
          recentPayments: [],
        },
      });
    }
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    if (path === "/api/workspace/billing/collections") {
      return route.fulfill({
        json: {
          ...board,
          settings: { ...board.settings, enabled: true, emailOptIn: false, emailOptInReady: true },
        },
      });
    }
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto("/workspace/billing/invoices");
  await page.getByRole("button", { name: "Collections" }).click();
  await expect(page.getByRole("heading", { name: "Autopilot" })).toBeVisible();
  await expect(page.getByText("This barn already had Autopilot on from before automatic emails.")).toBeVisible();
  await page.getByRole("button", { name: "Email clients automatically" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Email clients automatically?");
  await expect(ask).toContainText("Clients will get an email reminder with a pay link on the schedule you choose. Nothing is sent during quiet hours, and you can turn this off anytime.");
  await page.setViewportSize({ width: 1440, height: 900 });
  await ask.screenshot({ path: "/opt/cursor/artifacts/autopilot-opt-in-prompt.png" });
});

test("Collections asks before sending and includes confirm true", async ({ page }) => {
  const sends: unknown[] = [];
  await openCollections(page);
  await page.route("**/api/workspace/billing/collections/send", async (route) => {
    sends.push(route.request().postDataJSON?.() ?? {});
    return route.fulfill({ json: { sent: true, delivered: true, channel: "email", deliveryNote: "Reminder emailed to the client.", sms: false } });
  });
  await page.getByRole("button", { name: "Draft reminder" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Email Ada Owens?");
  await expect(ask).toContainText("ada@example.test");
  expect(sends).toEqual([]);
  await ask.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => sends.length).toBe(1);
  expect(sends[0]).toMatchObject({ clientId: "ada", channel: "email", confirm: true });
  await expect(page.getByRole("status")).toContainText("Reminder emailed to the client.");
});
