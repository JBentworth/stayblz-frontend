import { expect, test, type Page, type Route } from "@playwright/test";
import { mkdirSync } from "node:fs";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ARTIFACTS = "/opt/cursor/artifacts";

const rules = [
  { slot: 1, enabled: true, offsetDays: -3, tone: "friendly", sendMode: "review", subject: "[Amount] due soon", body: "Hi [Client name], [Amount] is due [Due date]. Pay: [Pay link]" },
  { slot: 2, enabled: true, offsetDays: 0, tone: "firm", sendMode: "review", subject: "[Amount] due today", body: "Hi [Client name], [Amount] is due today." },
  { slot: 3, enabled: false, offsetDays: 7, tone: "final", sendMode: "review", subject: "[Amount] is past due", body: "Hi [Client name], [Amount] is past due." },
];

const draft = {
  id: "r1111111-1111-4111-8111-111111111111",
  clientId: "ada",
  clientName: "Ada Owens",
  invoiceIds: ["i1"],
  invoiceId: "i1",
  tone: "firm",
  channel: "email",
  subject: "$1,000.00 open",
  body: "Hi Ada Owens, $1,000.00 was due 2026-12-23. Pay: https://stayblz-app.com/pay/example",
  status: "pending",
  usedModel: false,
  createdAt: "2026-12-30T12:00:00Z",
};

const invoice = {
  id: "i1",
  number: "A-1",
  clientId: "ada",
  clientName: "Ada Owens",
  amountCents: 100000,
  dueOn: "2026-12-23",
  status: "open",
  chip: "Overdue 7 days",
  viewed: false,
  paid: false,
  draftId: draft.id,
  history: [{ id: "h1", invoiceId: "i1", kind: "drafted", channel: "email", body: draft.body, createdAt: "2026-12-30T12:00:00Z", ruleSlot: 1 }],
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
          settings: { enabled: true, defaultTone: "firm", cadenceDays: [-3, 0, 7], quietStartHour: 20, quietEndHour: 8, rules },
          drafts: [draft],
          invoices: [invoice],
          sms: true,
        },
      });
    }
    if (path === "/api/workspace/billing/reminders/invoices/i1/draft") return route.fulfill({ json: { draft } });
    if (path === "/api/workspace/billing/reminders/settings") {
      return route.fulfill({ json: { settings: { enabled: true, defaultTone: "firm", cadenceDays: [-3, 0, 7], quietStartHour: 20, quietEndHour: 8, rules } } });
    }
    return route.fulfill({ status: 200, json: {} });
  });
}

async function shot(page: Page, name: string, scrollTop = true) {
  mkdirSync(ARTIFACTS, { recursive: true });
  if (scrollTop) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage: false, animations: "disabled" });
}

test("barn reminders list, batch, preview, and settings at 390 and 1280", async ({ page }) => {
  test.setTimeout(90_000);
  await mockBarn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing/invoices?reminders=1");
  await expect(page.getByRole("heading", { name: "Invoices to remind" })).toBeVisible({ timeout: 40_000 });
  await expect(page.getByRole("button", { name: /Ada Owens/ })).toBeVisible();
  await expect(page.getByText("$1,000.00")).toBeVisible();
  await expect(page.getByText("Overdue 7 days")).toBeVisible();
  const chip = page.locator(".rem-chip").first();
  const chipBox = await chip.boundingBox();
  const rowBoxNow = await page.locator(".rem-row").first().boundingBox();
  expect(chipBox && rowBoxNow && chipBox.x >= rowBoxNow.x && chipBox.x + chipBox.width <= rowBoxNow.x + rowBoxNow.width + 1).toBeTruthy();
  const sendReminder = page.getByRole("button", { name: "Send reminder", exact: true });
  await expect(sendReminder).toBeVisible();
  await sendReminder.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const send = document.querySelector(".rem-send");
    const tab = document.querySelector(".gx-tabbar");
    if (!send || !tab) return;
    const gap = tab.getBoundingClientRect().top - send.getBoundingClientRect().bottom - 12;
    if (gap < 0) window.scrollBy(0, -gap);
  });
  const lastRow = page.getByRole("button", { name: /Ada Owens/ });
  const tabbar = page.locator(".gx-tabbar");
  await expect(tabbar).toBeVisible();
  const rowBox = await lastRow.boundingBox();
  const sendBox = await sendReminder.boundingBox();
  const tabBox = await tabbar.boundingBox();
  expect(rowBox && sendBox && tabBox && rowBox.y + rowBox.height <= tabBox.y + 1 && sendBox.y + sendBox.height <= tabBox.y + 1).toBeTruthy();
  await shot(page, "payment-reminders-390", false);

  await page.getByRole("checkbox", { name: "Select Ada Owens" }).check();
  await expect(page.getByRole("button", { name: "Send reminder (1)" })).toBeVisible();
  await sendReminder.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const send = document.querySelector(".rem-send");
    const tab = document.querySelector(".gx-tabbar");
    if (!send || !tab) return;
    const gap = tab.getBoundingClientRect().top - send.getBoundingClientRect().bottom - 12;
    if (gap < 0) window.scrollBy(0, -gap);
  });
  await shot(page, "payment-reminders-batch-390", false);

  await page.getByRole("button", { name: "Send reminder", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Reminder for Ada Owens" })).toBeVisible();
  await expect(page.getByText("Pay: https://stayblz-app.com/pay/example")).toBeVisible();
  await expect(page.getByText("was due Dec 23, 2026")).toBeVisible();
  await expect(page.getByText("Reminder 1 of 3 · drafted for email")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Email" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip" })).toBeVisible();
  await shot(page, "payment-reminders-preview-390");
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Reminder settings" }).click();
  await expect(page.getByRole("dialog", { name: "Reminder settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Draft reminders automatically" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Draft for me to review" }).first()).toBeVisible();
  await expect(page.getByRole("radio", { name: "Send automatically" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "[Client name]" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "[Pay link]" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
  await expect(page.getByLabel("Reminder 1 message")).toBeVisible();
  await shot(page, "payment-reminders-settings-390");
  await page.getByRole("button", { name: "Close" }).click();

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("button", { name: "Reminders", exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "Select Ada Owens" }).uncheck();
  await shot(page, "payment-reminders-1280");
  await page.getByRole("checkbox", { name: "Select Ada Owens" }).check();
  await shot(page, "payment-reminders-batch-1280");
  await page.getByRole("button", { name: "Send reminder", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Reminder for Ada Owens" })).toBeVisible();
  await shot(page, "payment-reminders-preview-1280");
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Reminder settings" }).click();
  await expect(page.getByLabel("Reminder 1 message")).toBeVisible();
  await shot(page, "payment-reminders-settings-1280");
});
