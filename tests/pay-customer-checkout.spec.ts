import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Customer pay-link checkout for a $10.00 invoice. The fee and total are on screen before Pay,
// and one Pay click charges the quoted total.

const TOKEN = "d".repeat(64);
const DUE = 1000;
const FEE = 30;
const TOTAL = 1030;
const CARD_FEE = {
  label: "Card processing fee",
  percentBps: 290,
  fixedCents: 30,
  maxBps: 300,
  blockedStates: ["CT", "MA"],
  creditCardsOnly: true,
};

const invoice = (over: Record<string, unknown> = {}) => ({
  id: "i1111111-1111-4111-8111-111111111111",
  number: "BR-0010",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  stableName: "Bishop Racing",
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "" },
  billTo: { name: "Joe Jones", email: "joe@example.test" },
  subtotal: DUE,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: DUE,
  paid: 0,
  refunded: 0,
  due: DUE,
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
  lines: [{ id: "l1", category: "training", description: "Day rate", quantity: 1, unit: DUE, shareBps: 10000, taxable: false, amount: DUE, horseId: null, horseName: null, serviceOn: "2026-12-01", chargeId: null }],
  payments: [],
  ...over,
});

type Mode = "credit" | "blocked" | "absorbed";

async function openCheckout(page: Page, mode: Mode) {
  const sent = { quote: [] as unknown[], pay: [] as unknown[] };
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === `/api/pay/${TOKEN}`) {
      return route.fulfill({
        json: {
          invoice: invoice(),
          signedIn: false,
          canPayOnline: true,
          processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
          cardFee: CARD_FEE,
        },
      });
    }
    if (path === `/api/pay/${TOKEN}/quote`) {
      const body = req.postDataJSON() as { paymentMethod?: string };
      sent.quote.push(body);
      const credit = body.paymentMethod === "tok_visa";
      const fee = mode === "credit" && credit ? FEE : 0;
      return route.fulfill({
        json: {
          label: "Card processing fee",
          invoiceCents: DUE,
          cardFeeCents: fee,
          totalCents: DUE + fee,
          surchargeApplied: fee > 0,
          funding: credit ? "credit" : body.paymentMethod === "tok_visa_debit" ? "debit" : null,
          collecting: mode !== "absorbed",
        },
      });
    }
    if (path === `/api/pay/${TOKEN}/pay`) {
      const body = req.postDataJSON() as { token?: string };
      sent.pay.push(body);
      const credit = body.token === "tok_visa" && mode === "credit";
      const amount = credit ? TOTAL : DUE;
      return route.fulfill({
        json: {
          payment: { id: "p1", status: body.token?.startsWith("btok_") ? "processing" : "succeeded", amount, channel: body.token?.startsWith("btok_") ? "bank" : "card", method: {}, refunded: 0, createdAt: "2026-12-10T12:00:00Z", cardFee: credit ? FEE : 0, invoiceAmount: DUE },
          invoice: invoice({ status: body.token?.startsWith("btok_") ? "open" : "paid", paid: body.token?.startsWith("btok_") ? 0 : DUE, due: body.token?.startsWith("btok_") ? DUE : 0, inFlight: !!body.token?.startsWith("btok_") }),
          paid: !body.token?.startsWith("btok_"),
        },
      });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.goto(`/pay/${TOKEN}`);
  const box = page.getByRole("complementary", { name: "Payment" });
  await expect(box.getByText("Invoice amount")).toBeVisible();
  await expect(box.getByRole("button", { name: /Bank \/ ACH/ })).toContainText("$0 fee");
  await expect(box.getByRole("button", { name: /Debit card/ })).toContainText("$0 fee");
  await expect(box.getByRole("button", { name: /Credit card/ })).toContainText("+$0.30");
  await expect(box.getByRole("button", { name: /Credit card/ })).toContainText("$10.30 total");
  return { sent, box };
}

async function fillCard(box: ReturnType<Page["getByRole"]>, number: string) {
  await box.getByRole("radio", { name: "Card" }).click();
  await box.getByLabel("Card number").fill(number);
  await box.getByLabel("Expiry").fill("12/34");
  await box.getByLabel("Security code").fill("123");
  await box.getByLabel("Name on the card").fill("Joe Jones");
}

async function payOnce(box: ReturnType<Page["getByRole"]>, label: string) {
  await expect(box.getByRole("button", { name: label })).toBeVisible();
  await expect(box.getByRole("button", { name: /^Pay \$/ })).toHaveCount(1);
  await box.getByRole("button", { name: label }).click();
}

test("ACH pays $10.00 with no second Pay prompt", async ({ page }) => {
  const { sent, box } = await openCheckout(page, "credit");
  await box.getByRole("button", { name: /Bank \/ ACH/ }).click();
  await expect(box.locator(".bl-order-summary").getByText("Total due")).toBeVisible();
  await expect(box.locator(".bl-order-summary").getByText("$10.00").first()).toBeVisible();
  await box.getByLabel("Account holder").fill("Joe Jones");
  await box.getByLabel("Routing number").fill("110000000");
  await box.getByLabel("Account number").fill("000123456789");
  await payOnce(box, "Pay $10.00");
  await expect(box.getByText("Your bank payment is on its way.").or(box.getByText("Paid. Thank you."))).toBeVisible();
  expect(sent.pay).toHaveLength(1);
  expect(sent.pay[0]).toMatchObject({ type: "bank", token: "btok_ok" });
});

test("a debit card pays $10.00 with no second Pay prompt", async ({ page }) => {
  const { sent, box } = await openCheckout(page, "credit");
  await fillCard(box, "4000 0566 5566 5556");
  await expect.poll(() => sent.quote.length).toBeGreaterThan(0);
  await expect(box.locator(".bl-order-summary").getByText("Total due")).toBeVisible();
  await payOnce(box, "Pay $10.00");
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay).toEqual([{ type: "card", token: "tok_visa_debit", key: expect.any(String) }]);
});

test("a credit card shows $10.30 before Pay and charges that total once", async ({ page }) => {
  const { sent, box } = await openCheckout(page, "credit");
  await fillCard(box, "4242 4242 4242 4242");
  const summary = box.locator(".bl-order-summary");
  await expect(summary.getByText("Subtotal")).toBeVisible();
  await expect(summary.getByText("$0.30")).toBeVisible();
  await expect(summary.getByText("Total due")).toBeVisible();
  await expect(summary.getByText("$10.30")).toBeVisible();
  await expect(box.getByRole("button", { name: "Pay $10.00" })).toHaveCount(0);
  expect(sent.pay).toEqual([]);
  await payOnce(box, "Pay $10.30");
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay).toEqual([{ type: "card", token: "tok_visa", key: expect.any(String), acceptedTotalCents: TOTAL, acceptedSurchargeCents: FEE, feeTermsVersion: "card-surcharge" }]);
});

test("CT and MA credit cards stay at $10.00", async ({ page }) => {
  const { sent, box } = await openCheckout(page, "blocked");
  await fillCard(box, "4242 4242 4242 4242");
  await expect.poll(() => sent.quote.length).toBeGreaterThan(0);
  await payOnce(box, "Pay $10.00");
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay).toEqual([{ type: "card", token: "tok_visa", key: expect.any(String) }]);
});

test("a barn that absorbs the card fee charges $10.00", async ({ page }) => {
  const { sent, box } = await openCheckout(page, "absorbed");
  await fillCard(box, "4242 4242 4242 4242");
  await expect.poll(() => sent.quote.length).toBeGreaterThan(0);
  await payOnce(box, "Pay $10.00");
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay).toEqual([{ type: "card", token: "tok_visa", key: expect.any(String) }]);
});

test("desktop and mobile checkout screenshots show the $10.30 credit-card total", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  const { box } = await openCheckout(page, "credit");
  await fillCard(box, "4242 4242 4242 4242");
  await expect(box.getByRole("button", { name: "Pay $10.30" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 1280 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "/opt/cursor/artifacts/pay-checkout-desktop.png" });
  await page.setViewportSize({ width: 390, height: 1400 });
  await box.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "/opt/cursor/artifacts/pay-checkout-mobile.png" });
});
