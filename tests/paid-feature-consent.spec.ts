import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const bank = {
  featureKey: "bank_link",
  title: "Stayblz Bank & Profit Linking",
  description: "Link the barn's bank and read profit. Stayblz bills the barn each month.",
  priceSummary: "Stayblz Bank & Profit Linking — $9.00 per month per barn",
  priceCents: 900,
  billingUnit: "monthly",
  termsVersion: "2026-12-17",
  approved: false,
  acceptedAt: null,
  acceptedByUserId: null,
};

function install(page: Page, hasPaymentMethod: boolean) {
  return page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ bankLink: true, sms: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") return json({ role: "owner", stableName: "Supreme Q Racing", merchant: null, settings: {} });
    if (path === "/api/workspace/billing/feature-consents" && route.request().method() === "GET") {
      return json({ hasPaymentMethod, features: [bank, { ...bank, featureKey: "sms", title: "Stayblz Texting", priceSummary: "Stayblz Texting — $0.05 per text segment", description: "Text from the barn." }] });
    }
    if (path === "/api/workspace/billing/feature-consents" && route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      expect(body.accepted).toBe(true);
      expect(body.featureKey).toBe("bank_link");
      return json({ id: "consent-1", ...body, priceSummary: bank.priceSummary }, 201);
    }
    if (path === "/api/workspace/billing/bank/accounts") {
      return json({ categories: [], items: [], accounts: [], horses: [], loginRequired: false });
    }
    if (path === "/api/workspace/billing/bank/transactions") return json({ transactions: [] });
    if (path === "/api/workspace/billing/bank/profit") return json({ incomeCents: 0, expenseCents: 0, netCents: 0, months: [], expenses: [], horses: [] });
    if (path === "/api/billing/overview") {
      return json({
        settings: { mode: "test", enforcePaywalls: false },
        provider: { name: "test", live: false },
        profile: null,
        methods: hasPaymentMethod ? [{ id: "m1", type: "card", brand: "visa", last4: "4242", expMonth: 12, expYear: 2030, bankName: "", holderName: "Ada", test: true }] : [],
        subscriptions: [],
        features: [],
        trialUsed: [],
        bills: [],
        autopay: [],
        billers: [],
        catalog: [],
      });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    return json({});
  });
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("the price approval names the Stayblz cost and stays on the screen at every width", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await install(page, true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing/bank");
  const consent = page.getByRole("checkbox", { name: /I authorize Stayblz to connect to my bank via Plaid/ });
  await consent.click();
  await page.getByRole("button", { name: "Link your bank" }).click();
  await expect(page.getByText("Stayblz Bank & Profit Linking — $9.00 per month per barn").first()).toBeVisible();
  const approveBox = page.getByRole("checkbox", { name: /I understand this feature costs/ });
  const approve = page.getByRole("button", { name: "Approve & continue" });
  await expect(approve).toBeDisabled();
  await approveBox.click();
  await expect(approve).toBeEnabled();
  for (const width of [1440, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await noOverflow(page);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: "/opt/cursor/artifacts/paid-feature-approval-1280.png", fullPage: true });
});

test("without a card, the approval sends the person to add one and back", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await install(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing/bank");
  await page.getByRole("checkbox", { name: /I authorize Stayblz to connect to my bank via Plaid/ }).click();
  await page.getByRole("button", { name: "Link your bank" }).click();
  const add = page.getByRole("link", { name: "Add card or bank account" });
  await expect(add).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve & continue" })).toBeDisabled();
  await noOverflow(page);
  await page.screenshot({ path: "/opt/cursor/artifacts/paid-feature-card-390.png", fullPage: true });
  await add.click();
  await expect(page).toHaveURL(/\/billing\/methods\?/);
  await expect(page.getByText(/return to Stayblz Bank & Profit Linking/i)).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/billing/methods?returnTo=%2Fworkspace%2Fbilling%2Fbank&feature=bank_link");
  await install(page, true);
  await page.reload();
  await expect(page.getByRole("link", { name: "Return to Stayblz Bank & Profit Linking" })).toBeVisible();
  await noOverflow(page);
});
