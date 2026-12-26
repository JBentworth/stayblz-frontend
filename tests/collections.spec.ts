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

const collectionsOffer = {
  featureKey: "ai_collections",
  title: "Stayblz Automated Collections",
  description: "Follow up on unpaid invoices.",
  priceSummary: "Stayblz Automated Collections",
  priceCents: 0,
  billingUnit: "monthly",
  termsVersion: "2026-12-17",
  approved: true,
  acceptedAt: "2026-12-17T00:00:00.000Z",
  acceptedByUserId: "m",
};

async function openCollections(page: Page, enabled = false) {
  let settings = { ...board.settings, enabled };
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
    if (path === "/api/workspace/billing/feature-consents") {
      return route.fulfill({ json: { hasPaymentMethod: true, features: [collectionsOffer] } });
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
    if (path === "/api/workspace/billing/collections/settings") {
      const body = route.request().postDataJSON() as Partial<typeof settings> | null;
      if (body) settings = { ...settings, ...body };
      return route.fulfill({ json: { settings } });
    }
    if (path === "/api/workspace/billing/collections") return route.fulfill({ json: { ...board, settings } });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto("/workspace/billing/invoices");
  await page.getByRole("button", { name: "Collections" }).click();
  await expect(page.getByRole("heading", { name: /You're owed \$1,250\.00/ })).toBeVisible();
}

async function expectAutopilotLabels(page: Page) {
  await expect(page.getByRole("button", { name: "Include imported invoices" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Include held invoices" })).toBeVisible();
  await expect(page.getByRole("button", { name: "3 days before due" })).toBeVisible();
  await expect(page.getByRole("button", { name: "On due date" })).toBeVisible();
  await expect(page.getByRole("button", { name: "7 days late" })).toBeVisible();
  await expect(page.getByRole("button", { name: "14 days late" })).toBeVisible();
  await expect(page.getByRole("button", { name: "30 days late" })).toBeVisible();
}

test("Collections shows aging, a mocked reminder, and autopilot", async ({ page }) => {
  await openCollections(page);
  await expect(page.getByText("A balance is 46 days past due.")).toBeVisible();
  await page.getByRole("button", { name: "Draft reminder" }).click();
  await expect(page.getByRole("heading", { name: "Review before sending" })).toBeVisible();
  await expect(page.getByLabel("Message")).toHaveValue(/\$1,000\.00/);
  await expect(page.getByRole("heading", { name: "Autopilot" })).toBeVisible();
  await expect(page.getByText("Off right now. Turn on Autopilot to automatically follow up on unpaid invoices on the highlighted days below until they're paid (stops automatically once paid, held, or written off). Quiet hours: 8:00 PM to 8:00 AM MT. Manual reminders above always let you review the draft first.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Autopilot: Off" })).toBeVisible();
  await expectAutopilotLabels(page);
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
  await page.locator("section[aria-labelledby='col-auto']").screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-card-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await show(/You're owed/);
  await expect(page.getByRole("heading", { name: "Aging" })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-390.png" });
  await show("Review before sending");
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-draft-390.png" });
  await show("Autopilot");
  await expect(page.getByRole("button", { name: "Autopilot: Off" })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-390.png" });
  await page.locator("section[aria-labelledby='col-auto']").screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-card-390.png" });
});

test("Collections Autopilot explains automatic follow-up when it is on", async ({ page }) => {
  await openCollections(page, true);
  await page.getByRole("heading", { name: "Autopilot" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(page.getByText("On — Stayblz automatically sends follow-up reminders on the highlighted days below until each invoice is paid, moving from friendly to firm to final tone and skipping quiet hours (8:00 PM to 8:00 AM MT).")).toBeVisible();
  const toggle = page.getByRole("button", { name: "Autopilot: On" });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expectAutopilotLabels(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-on-desktop.png" });
  await page.locator("section[aria-labelledby='col-auto']").screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-on-card-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("heading", { name: "Autopilot" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-on-390.png" });
  await page.locator("section[aria-labelledby='col-auto']").screenshot({ path: "/opt/cursor/artifacts/collections-autopilot-on-card-390.png" });
});

test("Collections Autopilot toggle switches the explanation between off and on", async ({ page }) => {
  await openCollections(page);
  await page.getByRole("heading", { name: "Autopilot" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(page.getByRole("button", { name: "Autopilot: Off" })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Autopilot: Off" }).click();
  await expect(page.getByRole("button", { name: "Autopilot: On" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("On — Stayblz automatically sends follow-up reminders on the highlighted days below until each invoice is paid, moving from friendly to firm to final tone and skipping quiet hours (8:00 PM to 8:00 AM MT).")).toBeVisible();
  await page.getByRole("button", { name: "Autopilot: On" }).click();
  await expect(page.getByRole("button", { name: "Autopilot: Off" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("Off right now. Turn on Autopilot to automatically follow up on unpaid invoices on the highlighted days below until they're paid (stops automatically once paid, held, or written off). Quiet hours: 8:00 PM to 8:00 AM MT. Manual reminders above always let you review the draft first.")).toBeVisible();
});
