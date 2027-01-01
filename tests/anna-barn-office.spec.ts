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

async function openBarn(page: Page, { approved = true, confirm = false, features = { barnAssistant: true, annaPricing: true, quickbooksImport: true } as Record<string, unknown> } = {}) {
  const seen = {
    confirm: 0,
    cancel: 0,
    qbImport: 0,
    qbUndo: 0,
    qbUndoConfirm: false,
    dayRates: 0,
    passThrough: 0,
    lateFees: 0,
    applyLateFees: 0,
    dayRatesConfirm: false,
    dayRatesBody: null as Record<string, unknown> | null,
    passThroughConfirm: false,
    lateFeesConfirm: false,
    applyLateFeesConfirm: false,
  };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } });
    if (path === "/api/features") return json(features);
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
        offer: { monthlyCents: 4900, yearlyCents: 49000, foundingMonthlyCents: 2900, foundingMonths: 3, plusMonthlyCents: 7900, monthlySummary: "$49.00 per month per barn", yearlySummary: "$490.00 per year per barn", foundingSummary: "$29.00 per month for 3 months", plusSummary: "$79.00 per month per barn", approved: features.annaPricing === true, pricingHeld: features.annaPricing !== true },
      });
    }
    if (path === "/api/workspace/billing/quickbooks/status") {
      return json({ onlineConfigured: true });
    }
    if (path === "/api/workspace/billing/quickbooks/preview") {
      return json({
        batchId: "b1111111-1111-4111-8111-111111111111",
        summary: "I found 42 clients, 63 horses, $18,420.00 outstanding across 57 invoices.",
        preview: {
          clients: Array.from({ length: 42 }, (_, i) => ({ name: `Client ${i + 1}` })),
          horses: Array.from({ length: 63 }, (_, i) => ({ name: `Horse ${i + 1}` })),
          invoices: Array.from({ length: 57 }, (_, i) => ({ number: `A-${i + 1}`, balanceCents: 32316, totalCents: 32316, status: "open" })),
          duplicates: [],
          skipped: [],
        },
      });
    }
    if (path === "/api/workspace/billing/quickbooks/import") {
      seen.qbImport += 1;
      return json({ ok: true, alreadyImported: false });
    }
    if (path === "/api/workspace/billing/quickbooks/undo") {
      seen.qbUndo += 1;
      seen.qbUndoConfirm = req.postDataJSON()?.confirm === true;
      return json({ ok: true });
    }
    if (path === "/api/ai/assistant/chat/stream") {
      return json({ error: "Not found", code: "route_not_found" }, 404);
    }
    if (path === "/api/ai/assistant/speech") {
      return route.fulfill({ status: 404, json: { error: "Not found", code: "route_not_found" } });
    }
    if (path === "/api/ai/assistant/chat" || path === "/api/workspace/billing/assistant/chat") {
      const message = typeof req.postDataJSON()?.message === "string" ? req.postDataJSON().message : "";
      if (!approved && /remind|send|bill owners|create/i.test(message)) {
        return json({ error: "Approve Anna", code: "FEATURE_CONSENT_REQUIRED", featureKey: "barn_assistant", title: "Anna, Stayblz Barn Assistant", priceSummary: "Anna — $49.00 per month per barn", priceCents: 4900, termsVersion: "2026-12-17" }, 402);
      }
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
    if (
      path === "/api/workspace/billing/assistant/actions/a1111111-1111-4111-8111-111111111111/confirm" ||
      path === "/api/ai/assistant/actions/a1111111-1111-4111-8111-111111111111/confirm"
    ) {
      seen.confirm += 1;
      return json({ ok: true, kind: "send_reminders", result: {} });
    }
    if (
      path === "/api/workspace/billing/assistant/actions/a1111111-1111-4111-8111-111111111111/cancel" ||
      path === "/api/ai/assistant/actions/a1111111-1111-4111-8111-111111111111/cancel"
    ) {
      seen.cancel += 1;
      return json({ ok: true });
    }
    if (path === "/api/workspace/billing/day-rates") {
      if (req.method() === "POST") {
        seen.dayRates += 1;
        seen.dayRatesConfirm = req.postDataJSON()?.confirm === true;
        seen.dayRatesBody = req.postDataJSON();
        return json({ ok: true });
      }
      return json({ explanation: "The day rate is $95.00. Laid-up days bill the same day rate.", rates: { day_rate_cents: 9500, layup_rate_cents: 4000 } });
    }
    if (path === "/api/workspace/billing/pass-through/read") {
      return json({ summary: "Golden Gate exam $120.00", lines: [{ horseName: "Golden Gate", description: "exam", costCents: 12000, horseId: "h1111111-1111-4111-8111-111111111111" }] });
    }
    if (path === "/api/workspace/billing/pass-through") {
      seen.passThrough += 1;
      seen.passThroughConfirm = req.postDataJSON()?.confirm === true;
      return json({ chargeId: "ch-pass" });
    }
    if (path === "/api/workspace/billing/late-fees") {
      if (req.method() === "POST") {
        seen.lateFees += 1;
        seen.lateFeesConfirm = req.postDataJSON()?.confirm === true;
        return json({ ok: true });
      }
      return json({ explanation: "Late fee: $25.00 after 5 grace days." });
    }
    if (path === "/api/workspace/billing/late-fees/preview") {
      return json({
        rows: [{ invoiceId: "i1", number: "A-1", clientName: "Ada", amountCents: 2500, label: "Late fee for invoice A-1" }],
        standingRule: false,
      });
    }
    if (path === "/api/workspace/billing/late-fees/apply") {
      seen.applyLateFees += 1;
      seen.applyLateFeesConfirm = req.postDataJSON()?.confirm === true;
      return json({ created: [] });
    }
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
  return seen;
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

test("barns without Anna can still open chat, then see pricing from a quiet link", async ({ page }) => {
  await openBarn(page, { approved: false });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Anna" })).toBeVisible();
  await expect(page.getByText("Hi, I'm Anna.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Who owes me money?" })).toBeVisible();
  await page.getByRole("button", { name: "Who owes me money?" }).click();
  await expect(page.getByText("You're owed $500.00 across 1 owner.")).toBeVisible();
  await page.getByRole("button", { name: "See Anna pricing and details" }).click();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to chat" })).toBeVisible();
  await expect(page.getByAltText(/barn office manager/i)).toBeVisible();
  await expect(page.getByText("$49.00 per month per barn")).toBeVisible();
  await page.locator(".anna-log").evaluate((node) => { node.scrollTop = 0; });
  await page.locator(".anna-panel").screenshot({ path: "/opt/cursor/artifacts/anna-desktop-showcase.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".anna-log").evaluate((node) => { node.scrollTop = 0; });
  await page.locator(".anna-panel").screenshot({ path: "/opt/cursor/artifacts/anna-mobile-showcase.png" });
});

test("Anna pricing Back returns to chat, and Close then Ask Anna reopens chat", async ({ page }) => {
  await openBarn(page, { approved: false });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Anna/ })).toBeVisible();
  await expect(page.getByLabel("Ask Anna")).toBeVisible();
  await page.getByRole("button", { name: "See Anna pricing and details" }).click();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toBeVisible();
  await expect(page.getByText("$49.00 per month per barn")).toBeVisible();
  await expect(page.getByText("$29.00 per month for 3 months")).toBeVisible();
  await expect(page.getByText("$79.00 per month per barn")).toBeVisible();
  await expect(page.getByLabel("Ask Anna")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to chat" }).click();
  await expect(page.getByRole("heading", { name: /Anna/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toHaveCount(0);
  await expect(page.getByLabel("Ask Anna")).toBeVisible();
  await expect(page.getByRole("button", { name: "See Anna pricing and details" })).toBeVisible();

  await page.getByRole("button", { name: "See Anna pricing and details" }).click();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toBeVisible();
  await page.locator(".anna-panel").getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator(".anna-panel")).toHaveCount(0);
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Anna/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toHaveCount(0);
  await expect(page.getByLabel("Ask Anna")).toBeVisible();
  await expect(page.getByRole("button", { name: "See Anna pricing and details" })).toBeVisible();

  await page.getByRole("button", { name: "See Anna pricing and details" }).click();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toBeVisible();
  await page.locator(".anna-panel").getByRole("button", { name: "Close", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Anna/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toHaveCount(0);
  await expect(page.getByLabel("Ask Anna")).toBeVisible();
});

test("held Anna pricing hides the price link, price screen, and Approve Anna", async ({ page }) => {
  await openBarn(page, { approved: false, features: { barnAssistant: true, annaPricing: false, quickbooksImport: true } });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Anna" })).toBeVisible();
  await expect(page.getByText("Hi, I'm Anna.")).toBeVisible();
  await expect(page.getByRole("button", { name: "See Anna pricing and details" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Meet Anna" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Approve Anna for this barn" })).toHaveCount(0);
  await page.getByRole("button", { name: "Who owes me money?" }).click();
  await expect(page.getByText("You're owed $500.00 across 1 owner.")).toBeVisible();
  await expect(page.getByRole("button", { name: "See Anna pricing and details" })).toHaveCount(0);

  await openBarn(page, { approved: false, features: { barnAssistant: true, quickbooksImport: true } });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Anna" })).toBeVisible();
  await expect(page.getByRole("button", { name: "See Anna pricing and details" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Approve Anna for this barn" })).toHaveCount(0);
});

test("flags missing or false hide Ask Anna and the Anna panel", async ({ page }) => {
  await openBarn(page, { features: {} });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask Anna", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ask Anna how" })).toHaveCount(0);
  await expect(page.locator(".anna-panel")).toHaveCount(0);
  await expect(page.locator(".anna-launch")).toHaveCount(0);

  await openBarn(page, { features: { barnAssistant: false, FEATURE_BARN_ASSISTANT: "off" } });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask Anna", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ask Anna how" })).toHaveCount(0);
  await expect(page.locator(".anna-panel")).toHaveCount(0);
});

test("asking Anna on Barn Office sends the selected stable on the primary chat request", async ({ page }) => {
  const seen: { stableId?: string; barnId?: string; header?: string }[] = [];
  await openBarn(page);
  await page.route("**/api/ai/assistant/chat", async (route) => {
    const req = route.request();
    const payload = (req.postDataJSON() ?? {}) as { stableId?: string; barnId?: string };
    seen.push({
      stableId: payload.stableId,
      barnId: payload.barnId,
      header: req.headers()["x-stayblz-stable"],
    });
    await route.fulfill({
      json: {
        threadId: "t1111111-1111-4111-8111-111111111111",
        reply: "You're owed $500.00 across 1 owner.",
        pendingAction: null,
        suggestedPrompts: ["Who owes me money?"],
        speaker: "Anna",
      },
    });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await page.getByRole("button", { name: "Who owes me money?" }).click();
  await expect(page.getByText("You're owed $500.00 across 1 owner.")).toBeVisible();
  expect(seen.length).toBeGreaterThan(0);
  expect(seen[0]?.stableId).toBe(stable);
  expect(seen[0]?.barnId).toBe(stable);
  expect(seen[0]?.header).toBe(stable);
  await expect(page.getByRole("button", { name: "Ask Anna how" })).toHaveCount(0);
  await expect(page.locator("[data-barn-orb-slot]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ask Stayblz AI" })).toBeVisible();
});

test("Not now cancels a pending Anna action and does not confirm it", async ({ page }) => {
  const seen = await openBarn(page, { confirm: true });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await page.getByRole("button", { name: "Who owes me money?" }).click();
  await expect(page.getByRole("group", { name: "Confirm with Anna" })).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByText("Cancelled. Nothing was sent.")).toBeVisible();
  await expect(page.getByRole("group", { name: "Confirm with Anna" })).toHaveCount(0);
  expect(seen.cancel).toBe(1);
  expect(seen.confirm).toBe(0);
});

test("Confirm posts the pending Anna action and clears the card", async ({ page }) => {
  const seen = await openBarn(page, { confirm: true });
  await page.goto("/workspace/billing");
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await page.getByRole("button", { name: "Who owes me money?" }).click();
  await expect(page.getByRole("button", { name: "Send reminders" })).toBeVisible();
  await page.getByRole("button", { name: "Send reminders" }).click();
  await expect(page.getByText("Done. I saved that after you confirmed.")).toBeVisible();
  await expect(page.getByRole("group", { name: "Confirm with Anna" })).toHaveCount(0);
  expect(seen.confirm).toBe(1);
  expect(seen.cancel).toBe(0);
});

test("QuickBooks import shows a review card before anything is written", async ({ page }) => {
  await openBarn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing/import");
  await expect(page.getByRole("heading", { name: "Move over from QuickBooks or Google Sheets" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect QuickBooks Online" })).toHaveCount(0);
  await page.getByRole("button", { name: "Google Sheets or Excel" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "customers.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Customer,Email\nAda,ada@example.test\n"),
  });
  await expect(page.getByText("I found 42 clients, 63 horses, $18,420.00 outstanding across 57 invoices.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm & import 57 invoices — no emails or texts will be sent" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo import" })).toHaveCount(0);
  await page.locator(".qb-import").screenshot({ path: "/opt/cursor/artifacts/quickbooks-desktop-review.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Confirm & import 57 invoices — no emails or texts will be sent" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Confirm & import 57 invoices — no emails or texts will be sent" })).toBeVisible();
  await page.locator(".qb-import").screenshot({ path: "/opt/cursor/artifacts/quickbooks-mobile-review.png" });
});

test("quickbooksImport false hides the QuickBooks card", async ({ page }) => {
  await openBarn(page, { features: { barnAssistant: true, quickbooksImport: false } });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Move over from QuickBooks or Google Sheets" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Move invoices over" })).toHaveCount(0);
  await expect(page.locator(".qb-import")).toHaveCount(0);
  await page.goto("/workspace/billing/import");
  await expect(page).toHaveURL(/\/workspace\/billing$/);
});

test("QuickBooks Cancel leaves import uncalled, Confirm import reveals Undo, Undo asks first", async ({ page }) => {
  const seen = await openBarn(page);
  await page.goto("/workspace/billing/import");
  await page.getByRole("button", { name: "Google Sheets or Excel" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "customers.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Customer,Email\nAda,ada@example.test\n"),
  });
  await expect(page.getByRole("group", { name: "Confirm invoice import" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("group", { name: "Confirm invoice import" })).toHaveCount(0);
  expect(seen.qbImport).toBe(0);

  await page.locator('input[type="file"]').setInputFiles({
    name: "customers.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Customer,Email\nAda,ada@example.test\n"),
  });
  await expect(page.getByRole("button", { name: "Undo import" })).toHaveCount(0);
  await page.getByRole("button", { name: "Confirm & import 57 invoices — no emails or texts will be sent" }).click();
  await expect(page.getByRole("button", { name: "Undo import" })).toBeVisible();
  expect(seen.qbImport).toBe(1);

  await page.getByRole("button", { name: "Undo import" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  expect(seen.qbUndo).toBe(0);
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  expect(seen.qbUndo).toBe(0);
  await page.getByRole("button", { name: "Undo import" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Undo import" }).click();
  await expect(page.getByRole("group", { name: "Confirm invoice import" })).toHaveCount(0);
  expect(seen.qbUndo).toBe(1);
  expect(seen.qbUndoConfirm).toBe(true);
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

test("barnAssistant false hides extras, owner Anna, and statements", async ({ page }) => {
  await openBarn(page, { features: { barnAssistant: false, quickbooksImport: true } });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Day rates, bills, and late fees" })).toHaveCount(0);
  await page.goto("/workspace/billing/statements/h1111111-1111-4111-8111-111111111111");
  await expect(page).toHaveURL(/\/workspace\/billing$/);
  await expect(page.getByRole("heading", { name: "Golden Gate" })).toHaveCount(0);
  await page.goto("/billing");
  await expect(page.getByRole("button", { name: "Ask Anna about my bills" })).toHaveCount(0);
});

test("extras writes show a confirm card, Cancel writes nothing, Confirm posts confirm true", async ({ page }) => {
  const seen = await openBarn(page);
  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Day rates, bills, and late fees" })).toBeVisible();

  await expect(page.getByLabel("Default day rate ($)")).toHaveValue("95");
  await expect(page.getByLabel("Lay-up day rate ($)")).toHaveValue("40");
  await page.getByRole("button", { name: "Save default rates" }).click();
  await expect(page.getByRole("group", { name: "Confirm barn billing change" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(seen.dayRates).toBe(0);
  await page.getByRole("button", { name: "Save default rates" }).click();
  await page.getByRole("group", { name: "Confirm barn billing change" }).getByRole("button", { name: "Save default rates" }).click();
  await expect(page.getByText("Default day rates saved.")).toBeVisible();
  expect(seen.dayRates).toBe(1);
  expect(seen.dayRatesConfirm).toBe(true);
  expect(seen.dayRatesBody).toMatchObject({ dayRateCents: 9500, layupRateCents: 4000, confirm: true });

  await page.getByLabel("Vet, farrier, or shipping bill").fill("Golden Gate exam $120");
  await page.getByRole("button", { name: "Save pass-through bill" }).click();
  await expect(page.getByRole("group", { name: "Confirm barn billing change" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(seen.passThrough).toBe(0);
  await page.getByRole("button", { name: "Save pass-through bill" }).click();
  await page.getByRole("group", { name: "Confirm barn billing change" }).getByRole("button", { name: "Save pass-through bill" }).click();
  expect(seen.passThrough).toBe(1);
  expect(seen.passThroughConfirm).toBe(true);

  await page.getByRole("button", { name: "Save $25 late fee after 5 days" }).click();
  await expect(page.getByRole("group", { name: "Confirm barn billing change" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(seen.lateFees).toBe(0);
  await page.getByRole("button", { name: "Save $25 late fee after 5 days" }).click();
  await page.getByRole("group", { name: "Confirm barn billing change" }).getByRole("button", { name: "Save late-fee rule" }).click();
  expect(seen.lateFees).toBe(1);
  expect(seen.lateFeesConfirm).toBe(true);

  await page.getByRole("button", { name: "Approve late fees on their own invoices" }).click();
  await expect(page.getByRole("group", { name: "Confirm barn billing change" })).toBeVisible();
  await expect(page.getByText("A-1")).toBeVisible();
  await expect(page.getByText("Ada · $25.00")).toBeVisible();
  await expect(page.getByText("Total late fees: $25.00")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(seen.applyLateFees).toBe(0);
  await page.getByRole("button", { name: "Add late fees to the next invoice" }).click();
  await expect(page.getByText("next draft invoice")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Approve late fees on their own invoices" }).click();
  await page.getByRole("group", { name: "Confirm barn billing change" }).getByRole("button", { name: "Approve late fees" }).click();
  expect(seen.applyLateFees).toBe(1);
  expect(seen.applyLateFeesConfirm).toBe(true);
});
