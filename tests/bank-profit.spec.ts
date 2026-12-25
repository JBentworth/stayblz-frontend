import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Owner User", role: "member" };
const stableId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function install(page: import("@playwright/test").Page, bank: { empty: boolean }) {
  return page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/features") return json({ bankLink: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") return json({ role: "owner", stableName: "Supreme Q Racing", merchant: null, settings: {} });
    if (path === "/api/workspace/billing/bank/link-token" && route.request().method() === "POST") {
      expect(route.request().postDataJSON().consentAccepted).toBe(true);
      return json({ linkToken: "link-sandbox-test" });
    }
    if (path === "/api/workspace/billing/bank/exchange" && route.request().method() === "POST") {
      expect(route.request().postDataJSON().publicToken).toBe("public-sandbox-test");
      return json({ id: "item-1" }, 201);
    }
    if (path === "/api/workspace/billing/bank/accounts") {
      return json(bank.empty ? {
        categories: [{ id: "feed", label: "Feed", kind: "expense" }, { id: "purses", label: "Purses", kind: "income" }, { id: "training-income", label: "Training", kind: "income" }, { id: "training-expense", label: "Training", kind: "expense" }],
        items: [],
        accounts: [],
        horses: [],
        loginRequired: false,
      } : {
        categories: [{ id: "feed", label: "Feed", kind: "expense" }, { id: "purses", label: "Purses", kind: "income" }, { id: "training-income", label: "Training", kind: "income" }, { id: "training-expense", label: "Training", kind: "expense" }],
        loginRequired: true,
        items: [{ id: "item-1", institution_name: "First Platypus Bank", status: "login_required", last_synced_at: "2026-03-02T15:00:00Z" }],
        accounts: [{ id: "acc-1", item_id: "item-1", name: "Operating", mask: "4412", subtype: "checking", current_cents: 2500000, available_cents: 2400000 }],
        horses: [{ id: "horse-1", name: "Ace" }],
      });
    }
    if (path === "/api/workspace/billing/bank/transactions") {
      return json({
        transactions: bank.empty ? [] : [{
          id: "txn-1",
          name: "County purse",
          merchantName: "County",
          amountCents: -450000,
          bookedOn: "2026-03-02",
          category: "purses",
          horseId: "horse-1",
          personal: false,
          excluded: false,
          pending: false,
          suggestion: { id: "inv-1", number: "104" },
        }],
        rules: [],
      });
    }
    if (path === "/api/workspace/billing/bank/profit") {
      return json(bank.empty ? { incomeCents: 0, expenseCents: 0, netCents: 0, months: [], expenses: [], horses: [] } : {
        incomeCents: 450000,
        expenseCents: 80000,
        netCents: 370000,
        months: [{ month: "2026-03", incomeCents: 450000, expenseCents: 80000, netCents: 370000 }],
        expenses: [{ category: "feed", cents: 80000 }],
        horses: [{ id: "horse-1", name: "Ace", netCents: 370000 }],
      });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    return json({});
  });
}

test("bank and profitability stays hidden until the flag is on, then links a bank", async ({ page }) => {
  await page.route("**/cdn.plaid.com/**", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `window.Plaid={create:function(config){return{open:function(){config.onSuccess("public-sandbox-test",{institution:{name:"First Platypus Bank"}});},exit:function(){},destroy:function(){}};}};`,
  }));
  await install(page, { empty: true });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/bank");
  const consent = page.getByRole("checkbox", { name: /I authorize Stayblz to connect to my bank via Plaid/ });
  await expect(consent).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("button", { name: "Link your bank" })).toBeDisabled();
  await expect(page.getByText("No results")).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/bank-consent-1280.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/bank-consent-390.png", fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await consent.click();
  await page.getByRole("button", { name: "Link your bank" }).click();
  await expect(page.getByRole("button", { name: "Link your bank" })).toBeVisible();
});

test("linked accounts, transactions, and profit render on desktop and a phone", async ({ page }) => {
  await install(page, { empty: false });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/bank");
  await expect(page.getByRole("heading", { name: "Reconnect your bank" })).toBeVisible();
  await expect(page.getByText("Operating · 4412")).toBeVisible();
  await expect(page.getByText("County purse")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark invoice 104 paid" })).toBeVisible();
  await expect(page.getByText("$3,700.00").first()).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/bank-profit-1280.png", fullPage: true });
  for (const width of [768, 1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/bank-profit-390.png", fullPage: true });
});
