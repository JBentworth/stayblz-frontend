import { expect, test, type Page } from "@playwright/test";

const stableId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Owner User", role: "member", email: "owner@example.test" };
const processor = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_" + "Ab12".repeat(6), payoutBankInStayblz: false };
const fees = {
  card: { bps: 299, fixed: 30, cap: 0 },
  bank: { bps: 100, fixed: 0, cap: 500 },
  keyed: { bps: 350, fixed: 30, cap: 0 },
  reader: { bps: 250, fixed: 5, cap: 0 },
};

async function openSettings(page: Page, { merchant = false }: { merchant?: boolean } = {}) {
  const saved: unknown[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "LG Racing / Supreme Q", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "LG Racing / Supreme Q",
        settings: { mode: "live", fees, payoutDelayDays: 2 },
        merchant: merchant ? { status: "pending", charges_enabled: false } : null,
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 0,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/setup" && req.method() === "GET") {
      return json({
        merchant: merchant
          ? {
              status: "pending",
              charges_enabled: false,
              legal_name: "LG Racing / Supreme Q",
              business_type: "company",
              email: "",
              phone: "",
              statement_name: "LG Racing / Supreme Q ",
              payout: {},
              invoice_prefix: "LG",
              next_number: 1,
              terms_days: 15,
              default_memo: "",
              accept_card: true,
              accept_bank: true,
              test: false,
            }
          : null,
        suggested: { legalName: "LG Racing / Supreme Q", statementName: "LG Racing / Supreme Q ", invoicePrefix: "LG" },
        processor,
      });
    }
    if (path === "/api/workspace/billing/setup" && req.method() === "PUT") {
      saved.push(req.postDataJSON());
      return json({ ok: true });
    }
    return route.fulfill({ status: 403, json: { error: "Private" } });
  });
  await page.goto("/workspace/billing/settings");
  await expect(page.getByRole("heading", { name: merchant ? "Payments settings" : "Set up payments" })).toBeVisible();
  return saved;
}

test("Stripe setup marks email required and shows the error next to the field", async ({ page }) => {
  const saved = await openSettings(page);
  const email = page.getByLabel("Email on invoices");
  await expect(email).toHaveAttribute("aria-required", "true");
  await expect(page.locator(".bl-field").filter({ has: email }).locator("em")).toHaveCount(0);
  await page.getByRole("checkbox", { name: /I'm allowed to take payments/ }).check();
  await page.getByRole("button", { name: "Set up payments" }).click();
  await expect(page.locator("#sb-email-error")).toHaveText("Enter an email address. Stripe needs it to set up this stable's payments account.");
  expect(saved).toEqual([]);
});

test("Settings shows the fee schedule from billing overview next to the terms checkbox", async ({ page }) => {
  await openSettings(page);
  const schedule = page.getByText("Stayblz fees on payments made through Stayblz");
  await expect(schedule).toBeVisible();
  await expect(page.getByText("2.99% + $0.30")).toBeVisible();
  await expect(page.getByText("1% (max $5.00)")).toBeVisible();
  await expect(page.getByText("3.5% + $0.30")).toBeVisible();
  await expect(page.getByText("2.5% + $0.05")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /I'm allowed to take payments/ })).toBeVisible();
});

test("statement name is trimmed and kept within 22 characters", async ({ page }) => {
  await openSettings(page);
  const statement = page.getByLabel("Name on card statements (up to 22 characters)");
  await expect(statement).toHaveValue("LG RACING SUPREME Q");
  await statement.fill("LG RACING / SUPREME Q ");
  await statement.blur();
  await expect(statement).toHaveValue("LG RACING SUPREME Q");
  await expect(page.getByText("19/22")).toBeVisible();
});
