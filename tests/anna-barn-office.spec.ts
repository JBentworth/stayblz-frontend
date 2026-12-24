import { test, expect, type Page, type Route } from "@playwright/test";
import fs from "node:fs";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const overviewData = {
  role: "owner",
  stableName: "Bishop Racing",
  settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: stable, status: "active", legal_name: "Bishop Racing LLC", business_type: "company", email: "office@bishop.test", phone: "", statement_name: "BISHOP", payout: { bankName: "Stayblz Test Bank", last4: "6789" }, invoice_prefix: "BR", next_number: 8, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: true },
  balance: { available: 110543, pending: 2000, gross: 113950, fees: 3407, refunds: 0, paidOut: 0 },
  invoices: { drafts: 1, open: 2, openTotal: 202500, overdue: 1, overdueTotal: 59300, paid30: 113950 },
  charges: { unbilled: 3, unbilledTotal: 120000 },
  clients: 3,
  recentPayments: [],
};

async function openBarn(page: Page, { approved = true, confirm = false } = {}) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } });
    if (path === "/api/features") return json({ barnAssistant: true, quickbooksImport: true });
    if (path === "/api/billing/overview") return json({ plans: [], subscriptions: [], invoices: [], methods: [] });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") return json(overviewData);
    if (path === "/api/workspace/billing/feature-consents") {
      return json({
        hasPaymentMethod: true,
        features: [{ featureKey: "barn_assistant", title: "Anna, Stayblz Barn Assistant", description: "", priceSummary: "Anna — $49.00 per month per barn", priceCents: 4900, billingUnit: "monthly", termsVersion: "2026-12-17", approved, acceptedAt: approved ? "2026-12-24T00:00:00Z" : null, acceptedByUserId: approved ? "m" : null }],
      });
    }
    if (path === "/api/workspace/billing/assistant") {
      return json({
        name: "Anna",
        welcome: "Hi, I'm Anna. I can tell you who owes money, set a monthly board bill, remind owners, and walk you through Barn Office.",
        suggestedPrompts: ["Who owes me money?", "Set up my barn with Anna"],
        checklist: { steps: [{ id: "stripe", label: "Finish Stripe setup", done: false, path: "/workspace/billing/settings" }], done: 0, total: 1 },
        offer: { monthlyCents: 4900, yearlyCents: 49000, foundingMonthlyCents: 2900, foundingMonths: 3, plusMonthlyCents: 7900, monthlySummary: "$49.00 per month per barn", yearlySummary: "$490.00 per year per barn", foundingSummary: "$29.00 per month for 3 months", plusSummary: "$79.00 per month per barn" },
      });
    }
    if (path === "/api/workspace/billing/quickbooks/preview") {
      return json({ batchId: "b1111111-1111-4111-8111-111111111111", summary: "I found 42 clients, 63 horses, $18,420.00 outstanding across 57 invoices." });
    }
    if (path === "/api/workspace/billing/assistant/chat") {
      if (!approved) return json({ error: "Approve Anna", code: "FEATURE_CONSENT_REQUIRED", featureKey: "barn_assistant", title: "Anna, Stayblz Barn Assistant", priceSummary: "Anna — $49.00 per month per barn", termsVersion: "2026-12-17" }, 402);
      const message = typeof req.postDataJSON()?.message === "string" ? req.postDataJSON().message : "";
      if (/set up my barn/i.test(message)) {
        return json({
          threadId: "t1111111-1111-4111-8111-111111111111",
          reply: "Here is what I will create for Bishop Racing. Nothing is saved until you confirm.",
          pendingAction: { id: "a2222222-2222-4222-8222-222222222222", kind: "apply_setup", title: "Create this barn setup", summary: "Horses: Golden Gate. Owners: Ada. Nothing is saved until you confirm.", confirmLabel: "Create this setup" },
          suggestedPrompts: ["Set up my barn with Anna"],
          navigateTo: null,
          highlight: null,
          speaker: "Anna",
        });
      }
      return json({
        threadId: "t1111111-1111-4111-8111-111111111111",
        reply: confirm ? "I can remind 1 client who is 15+ days late. Review the card and confirm before anything is sent." : "You're owed $500.00 across 1 owner.\nAda: $500.00 on A-1 for Golden Gate (15 days late)",
        pendingAction: confirm
          ? { id: "a1111111-1111-4111-8111-111111111111", kind: "send_reminders", title: "Send reminders to 1 client", summary: "Ada: $500.00. Nothing is sent until you confirm.", confirmLabel: "Send reminders" }
          : null,
        suggestedPrompts: ["Who owes me money?"],
        navigateTo: null,
        highlight: null,
        speaker: "Anna",
      });
    }
    if (path === "/api/workspace/billing/day-rates") return json({ explanation: "The day rate is $95.00.", rates: { day_rate_cents: 9500, layup_rate_cents: null } });
    if (path === "/api/workspace/billing/late-fees") return json({ explanation: "Late fee: $25.00 after 5 grace days." });
    if (path === "/api/workspace/billing/horses") return json({ horses: [{ id: "h1111111-1111-4111-8111-111111111111", name: "Golden Gate", owners: [], billedBps: 0 }] });
    if (path.startsWith("/api/workspace/billing/statements/")) {
      return json({
        horse: { id: "h1111111-1111-4111-8111-111111111111", name: "Golden Gate", photoUrl: null },
        partners: [{ clientId: "c1", name: "Ada", shareBps: 5000 }],
        charges: [{ id: "ch1", description: "December board", amountCents: 80000, ownerCents: 40000, receiptName: "vet.jpg", receiptUrl: null }],
        invoices: [],
        entries: [{ raceDate: "2026-12-26", raceNumber: 4, track: "Oaklawn" }],
        results: [{ raceDate: "2026-11-02", finish: "1", track: "Churchill Downs" }],
      });
    }
    if (path.startsWith("/api/workspace/billing/")) return json({ invoices: [], clients: [], horses: [], charges: [], payments: [] });
    return json({});
  });
}

test("Anna opens on Barn Office with suggested prompts and a confirm card", async ({ page }) => {
  await openBarn(page, { confirm: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Anna" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Who owes me money?" })).toBeVisible();
  await page.getByRole("button", { name: "Who owes me money?" }).click();
  await expect(page.getByRole("group", { name: "Confirm with Anna" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send reminders" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Not now" })).toBeVisible();
  fs.mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.locator(".anna-panel").screenshot({ path: "/opt/cursor/artifacts/anna-desktop-confirm.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".anna-panel").screenshot({ path: "/opt/cursor/artifacts/anna-mobile-confirm.png" });
});

test("mobile Barn Office opens Anna from the page button", async ({ page }) => {
  await openBarn(page, { confirm: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Anna" })).toBeVisible();
});

test("barns without Anna see the upgrade showcase", async ({ page }) => {
  await openBarn(page, { approved: false });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toBeVisible();
  await expect(page.getByAltText(/barn office manager/i)).toBeVisible();
  await expect(page.getByText("$49.00 per month per barn")).toBeVisible();
  await page.locator(".anna-log").evaluate((node) => { node.scrollTop = 0; });
  await page.locator(".anna-panel").screenshot({ path: "/opt/cursor/artifacts/anna-desktop-showcase.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".anna-log").evaluate((node) => { node.scrollTop = 0; });
  await page.locator(".anna-panel").screenshot({ path: "/opt/cursor/artifacts/anna-mobile-showcase.png" });
});

test("QuickBooks import shows a review card before anything is written", async ({ page }) => {
  await openBarn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Move over from QuickBooks" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect QuickBooks" })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "customers.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Customer,Email\nAda,ada@example.test\n"),
  });
  await expect(page.getByText("I found 42 clients, 63 horses, $18,420.00 outstanding across 57 invoices.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Import this QuickBooks batch" })).toBeVisible();
  await page.locator(".qb-import").screenshot({ path: "/opt/cursor/artifacts/quickbooks-desktop-review.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Import this QuickBooks batch" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Import this QuickBooks batch" })).toBeVisible();
  await page.locator(".qb-import").screenshot({ path: "/opt/cursor/artifacts/quickbooks-mobile-review.png" });
});

test("setup flow, owner statement, and owner Anna render on desktop and phone", async ({ page }) => {
  await openBarn(page);
  await page.route("**/api/billing/anna/chat", async (route) => {
    await route.fulfill({ json: { reply: "You owe $500.00.\nA-1: $500.00", payPath: "/pay/" + "a".repeat(64) } });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await page.getByRole("button", { name: "Set up my barn with Anna" }).click();
  await expect(page.getByRole("button", { name: "Create this setup" })).toBeVisible();
  await page.locator(".anna-panel").screenshot({ path: "/opt/cursor/artifacts/anna-desktop-setup.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".anna-panel").screenshot({ path: "/opt/cursor/artifacts/anna-mobile-setup.png" });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing/statements/h1111111-1111-4111-8111-111111111111");
  await expect(page.getByRole("heading", { name: "Golden Gate" })).toBeVisible();
  await expect(page.getByText("Ada: 50%")).toBeVisible();
  await page.locator(".owner-statement").screenshot({ path: "/opt/cursor/artifacts/owner-statement-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".owner-statement").screenshot({ path: "/opt/cursor/artifacts/owner-statement-mobile.png" });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/billing");
  await page.getByRole("button", { name: "Ask Anna about my bills" }).click();
  await page.getByLabel("Ask Anna").fill("What do I owe?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("You owe $500.00.")).toBeVisible();
  await page.locator(".owner-anna").screenshot({ path: "/opt/cursor/artifacts/owner-anna-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".owner-anna").screenshot({ path: "/opt/cursor/artifacts/owner-anna-mobile.png" });
});
