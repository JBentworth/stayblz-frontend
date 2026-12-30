import { expect, test, type Page, type Route } from "@playwright/test";

// SB-086: /workspace/billing/invoices/new showed "We kept what you typed · Start over" when nothing was typed.
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const draftKey = `stayblz.draft.u.m.stable-invoice-${stable}`;
const stripe = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };

const overview = (merchant: Record<string, unknown> | null) => ({
  role: "owner",
  stableName: "Bishop Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant,
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
});

async function signedIn(page: Page, merchant: Record<string, unknown> | null = null) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor: stripe } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview(merchant) });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [{ id: "c1", name: "Eve Evans", email: "eve@example.test", phone: "", company: "", notes: "", archived: false }] } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: [] } });
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
}

const storedDraft = (page: Page) => page.evaluate((k) => localStorage.getItem(k), draftKey);
const kept = (page: Page) => page.getByText("We kept what you typed");

async function openNewInvoice(page: Page, query = "") {
  await page.goto(`/workspace/billing/invoices/new${query}`);
  await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toBeVisible({ timeout: 20_000 });
  // Let the overview load and the 250 ms draft save settle.
  await expect(page.getByRole("combobox", { name: "Bill to" })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(900);
}

for (const width of [1280, 500]) {
  test(`SB-086: opening and cancelling a new invoice without typing keeps no draft (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signedIn(page);
    await openNewInvoice(page);
    // Payments aren't set up, so card/bank switch off automatically. That is not typing.
    await expect(page.getByLabel("Accept cards")).not.toBeChecked();
    expect(await storedDraft(page)).toBe(null);
    await page.getByRole("link", { name: "Cancel", exact: true }).click();
    await expect(page).toHaveURL(/\/workspace\/billing\/invoices$/);
    await openNewInvoice(page);
    await expect(kept(page)).toHaveCount(0);
    expect(await storedDraft(page)).toBe(null);
    // Leaving by navigating elsewhere (no Cancel) also keeps no draft.
    await page.goto("/workspace/billing");
    await openNewInvoice(page);
    await expect(kept(page)).toHaveCount(0);
  });
}

test("SB-086: opening from a client (?clientId=) without typing keeps no draft", async ({ page }) => {
  await signedIn(page);
  await openNewInvoice(page, "?clientId=c1");
  expect(await storedDraft(page)).toBe(null);
  await page.goto("/workspace/billing/invoices");
  await openNewInvoice(page, "?clientId=c1");
  await expect(kept(page)).toHaveCount(0);
});

test("SB-086: an older empty draft already in storage is ignored and cleared", async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 900 });
  await signedIn(page);
  await page.addInitScript((k) => {
    localStorage.setItem(
      k,
      JSON.stringify({
        v: { clientId: "", dueOn: "", memo: "", taxRate: "", allowCard: false, allowBank: false, rows: [{ key: "r2", category: "training", description: "", quantity: "1", price: "", taxable: false, horseId: "", serviceOn: "", shareBps: null, chargeId: null }] },
        at: Date.now(),
      }),
    );
  }, draftKey);
  await openNewInvoice(page);
  await expect(kept(page)).toHaveCount(0);
  expect(await storedDraft(page)).toBe(null);
});

test("SB-086: a real typed draft is kept, restored with the banner, and Start over clears it", async ({ page }) => {
  await signedIn(page);
  await openNewInvoice(page);
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("option", { name: "Eve Evans" }).click();
  await page.getByPlaceholder("Day rate, November").fill("December board");
  await page.getByLabel("Price ($)").fill("450.00");
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByLabel(/Note to the client/).fill("Thanks");
  await page.waitForTimeout(900);
  expect(await storedDraft(page)).not.toBe(null);
  await page.goto("/workspace/billing/invoices");
  await openNewInvoice(page);
  await expect(kept(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Start over" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Bill to" })).toHaveValue("Eve Evans");
  await expect(page.getByPlaceholder("Day rate, November")).toHaveValue("December board");
  await expect(page.getByLabel("Price ($)")).toHaveValue("450.00");
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(kept(page)).toHaveCount(0);
  await expect(page.getByPlaceholder("Day rate, November")).toHaveValue("");
  await page.waitForTimeout(900);
  expect(await storedDraft(page)).toBe(null);
  await page.goto("/workspace/billing/invoices");
  await openNewInvoice(page);
  await expect(kept(page)).toHaveCount(0);
});

test("SB-086: Cancel clears a real typed draft", async ({ page }) => {
  await signedIn(page);
  await openNewInvoice(page);
  await page.getByPlaceholder("Day rate, November").fill("Farrier");
  await page.waitForTimeout(900);
  expect(await storedDraft(page)).not.toBe(null);
  await page.getByRole("link", { name: "Cancel", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace\/billing\/invoices$/);
  expect(await storedDraft(page)).toBe(null);
  await openNewInvoice(page);
  await expect(kept(page)).toHaveCount(0);
  await expect(page.getByPlaceholder("Day rate, November")).toHaveValue("");
});

test("SB-086: with payments set up, an untouched form keeps no draft and a typed note is kept", async ({ page }) => {
  await signedIn(page, { stable_id: stable, status: "active", charges_enabled: true, payouts_enabled: true, accept_card: true, accept_bank: true });
  await openNewInvoice(page);
  expect(await storedDraft(page)).toBe(null);
  await page.goto("/workspace/billing/invoices");
  await openNewInvoice(page);
  await expect(kept(page)).toHaveCount(0);
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByLabel(/Note to the client/).fill("Board for December");
  await page.waitForTimeout(900);
  expect(await storedDraft(page)).not.toBe(null);
  await page.goto("/workspace/billing/invoices");
  await openNewInvoice(page);
  await expect(kept(page)).toBeVisible();
  await expect(page.getByLabel(/Note to the client/)).toHaveValue("Board for December");
});
