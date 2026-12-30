import { expect, test, type Page } from "@playwright/test";

// Public pay link: short and legacy tokens open the same bill. Payment logic is unchanged.

const SHORT = "k7Qm2nX9pL4vR8wY3tZ1uA";
const LEGACY = "b".repeat(64);

const invoice = {
  id: "i1111111-1111-4111-8111-111111111111",
  number: "BR-0010",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  stableName: "Bishop Racing",
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "" },
  billTo: { name: "Joe Jones", email: "joe@example.test" },
  subtotal: 1000,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 1000,
  paid: 0,
  refunded: 0,
  due: 1000,
  allowCard: true,
  allowBank: true,
  memo: "",
  dueOn: "2099-12-15",
  issuedAt: "2026-12-10T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-10T12:00:00Z",
  lines: [{ id: "l1", category: "training", description: "Day rate", quantity: 1, unit: 1000, shareBps: 10000, taxable: false, amount: 1000, horseId: null, horseName: null, serviceOn: "2026-12-01", chargeId: null }],
  payments: [],
};

async function mockPay(page: Page, token: string) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === `/api/pay/${token}`) {
      return route.fulfill({
        json: {
          invoice,
          signedIn: false,
          canPayOnline: true,
          processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
        },
      });
    }
    if (path === "/api/pay/processor") {
      return route.fulfill({ json: { processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } } });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
}

test("a short pay link opens the bill and keeps the glass pay page on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPay(page, SHORT);
  await page.goto(`/pay/${SHORT}`);
  await expect(page.getByRole("heading", { name: "Bishop Racing LLC" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Payment" })).toBeVisible();
  const pay = page.getByRole("button", { name: /Pay \$10\.00/ });
  await expect(pay).toBeVisible();
  const payLook = await pay.evaluate((el) => {
    const style = getComputedStyle(el);
    return { image: style.backgroundImage, color: style.backgroundColor };
  });
  expect(payLook.image).toMatch(/linear-gradient/);
  const bank = page.getByRole("radio", { name: "Bank account (ACH)" });
  await expect(bank).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Lowest fee")).toBeVisible();
  const bankFill = await bank.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bankFill).not.toBe("rgb(13, 159, 116)");
  expect(bankFill).not.toBe("rgb(10, 127, 94)");
  await expect(page.getByRole("radio", { name: "Card" })).toHaveAttribute("aria-checked", "false");
  const dueLook = await page.locator(".bl-pay-page .bl-summary-price strong, .bl-pay-page .is-due dd").first().evaluate((el) => {
    const style = getComputedStyle(el);
    return { image: style.backgroundImage, color: style.color };
  });
  expect(dueLook.image).toMatch(/linear-gradient/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page).toHaveTitle(/Invoice from Bishop Racing LLC/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  const payBox = page.getByRole("complementary", { name: "Payment" });
  const invoiceCard = page.locator(".bl-invoice");
  const payTop = await payBox.evaluate((el) => el.getBoundingClientRect().top);
  const invoiceTop = await invoiceCard.evaluate((el) => el.getBoundingClientRect().top);
  expect(payTop).toBeLessThan(invoiceTop);
});

test("a legacy 64-character pay link still opens the same bill", async ({ page }) => {
  await mockPay(page, LEGACY);
  await page.goto(`/pay/${LEGACY}`);
  await expect(page.getByRole("heading", { name: "Bishop Racing LLC" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay \$10\.00/ })).toBeVisible();
});
