import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const TOKEN = "k7Qm2nX9pL4vR8wY3tZ1uA";
const ARTIFACTS = "/opt/cursor/artifacts";

const invoice = {
  id: "i1111111-1111-4111-8111-111111111111",
  number: "SQR-0006",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  stableName: "Supreme Q Racing",
  from: { name: "Supreme Q Racing", email: "office@supremeqracing.com", phone: "" },
  billTo: { name: "Saul Mendoza", email: "saul@example.test" },
  subtotal: 68000,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 68000,
  paid: 0,
  refunded: 0,
  due: 68000,
  allowCard: true,
  allowBank: true,
  memo: "",
  dueOn: "2026-05-04",
  issuedAt: "2026-12-10T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-10T12:00:00Z",
  lines: [{ id: "l1", category: "board", description: "Board", quantity: 1, unit: 68000, shareBps: 10000, taxable: false, amount: 68000, horseId: null, horseName: null, serviceOn: "2026-12-01", chargeId: null }],
  payments: [],
};

async function mockGuestAch(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: { smsSelfServeNumbers: true, guestAch: true } });
    if (path === `/api/pay/${TOKEN}`) {
      return route.fulfill({
        json: {
          invoice,
          signedIn: false,
          canPayOnline: true,
          guestAch: true,
          processor: { provider: "stripe", live: false, label: "Stripe", publishableKey: "pk_test_1234567890abcd", payoutBankInStayblz: false },
        },
      });
    }
    if (path === "/api/pay/processor") {
      return route.fulfill({ json: { processor: { provider: "stripe", live: false, label: "Stripe", publishableKey: "pk_test_1234567890abcd", payoutBankInStayblz: false } } });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
}

async function shot(page: Page, name: string) {
  mkdirSync(ARTIFACTS, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage: true, animations: "disabled" });
}

test("guest pay links lead with ACH when guest bank pay is on", async ({ page }) => {
  await mockGuestAch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/pay/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  const payWith = page.getByRole("radiogroup", { name: "Pay with" });
  await expect(payWith.getByRole("radio").nth(0)).toHaveAttribute("aria-label", "Bank account (ACH)");
  await expect(page.getByRole("radio", { name: "Bank account (ACH)" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Lowest fee")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay $680.00" })).toBeVisible();
  await expect(page.getByLabel("Name on the account")).toHaveValue("Saul Mendoza");
  await expect(page.getByText("Bank payments on this link need a Stayblz account.")).toHaveCount(0);
  await shot(page, "pay-guest-ach-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "pay-guest-ach-1280");
  await page.getByRole("radio", { name: "Card" }).click();
  await expect(page.getByRole("radio", { name: "Card" })).toHaveAttribute("aria-checked", "true");
});
