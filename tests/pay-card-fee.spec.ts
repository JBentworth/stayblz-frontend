import { expect, test, type Page } from "@playwright/test";

// /pay card processing fee. Every API is mocked, including POST /api/pay/:token/quote.
// A credit-card quote shows the fee and the new total as soon as the card is known, so Pay already shows the total.
// Debit, bank, a quote with no fee, and a missing quote route keep a one-step payment.

const TOKEN = "c".repeat(64);
const DUE = 143250;
const FEE = 4489;
const TOTAL = DUE + FEE;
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
  number: "BR-0007",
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
  lines: [{ id: "l1", category: "training", description: "Day rate, December", quantity: 30, unit: 4775, shareBps: 10000, taxable: false, amount: DUE, horseId: null, horseName: null, serviceOn: "2026-12-01", chargeId: null }],
  payments: [],
  ...over,
});

type QuoteMode = "credit" | "none" | "missing" | "off";

async function openPay(page: Page, mode: QuoteMode) {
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
          ...(mode === "missing" ? {} : { cardFee: CARD_FEE }),
        },
      });
    }
    if (path === `/api/pay/${TOKEN}/quote`) {
      const body = req.postDataJSON() as { paymentMethod?: string; methodId?: string };
      sent.quote.push(body);
      if (mode === "missing") return route.fulfill({ status: 404, json: { code: "route_not_found", error: "Route not found." } });
      const credit = body.paymentMethod === "tok_visa" || !!body.methodId;
      const fee = mode === "credit" && credit ? FEE : 0;
      return route.fulfill({
        json: {
          label: "Card processing fee",
          invoiceCents: DUE,
          cardFeeCents: fee,
          totalCents: DUE + fee,
          surchargeApplied: fee > 0,
          funding: credit ? "credit" : body.paymentMethod === "tok_visa_debit" ? "debit" : null,
          collecting: mode !== "off",
        },
      });
    }
    if (path === `/api/pay/${TOKEN}/pay`) {
      const body = req.postDataJSON() as { token?: string; methodId?: string };
      sent.pay.push(body);
      const credit = (body.token === "tok_visa" || !!body.methodId) && mode === "credit";
      const amount = credit ? TOTAL : DUE;
      const payment = {
        id: "p1",
        status: "succeeded",
        amount,
        channel: body.token?.startsWith("btok_") ? "bank" : "card",
        method: {},
        refunded: 0,
        createdAt: "2026-12-10T12:00:00Z",
        fee: 1432,
        platformFee: 1432,
        cardFee: credit ? FEE : 0,
        invoiceAmount: DUE,
        receipt: credit
          ? [
              { label: "Invoice", amount: DUE },
              { label: "Card processing fee", amount: FEE },
              { label: "Total", amount: TOTAL },
            ]
          : undefined,
      };
      return route.fulfill({
        json: {
          payment,
          invoice: invoice({
            status: "paid",
            paid: DUE,
            due: 0,
            paidAt: "2026-12-10T12:05:00Z",
            payments: [payment],
          }),
          paid: true,
        },
      });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.goto(`/pay/${TOKEN}`);
  const box = page.getByRole("complementary", { name: "Payment" });
  await expect(box.getByRole("button", { name: /^Pay \$/ })).toBeVisible();
  return { sent, box };
}

async function fillCard(box: ReturnType<Page["getByRole"]>, number: string) {
  await box.getByRole("radio", { name: "Card" }).click();
  await box.getByLabel("Card number").fill(number);
  await box.getByLabel("Expiry").fill("12/34");
  await box.getByLabel("Security code").fill("123");
  await box.getByLabel("Name on the card").fill("Joe Jones");
}

test("a credit card shows the processing fee and new total before confirm, then prints the fee on the receipt", async ({ page }) => {
  const { sent, box } = await openPay(page, "credit");
  await expect(box.getByText("Invoice amount")).toBeVisible();
  await expect(box.getByRole("button", { name: /Credit card/ })).toBeVisible();
  await fillCard(box, "4242 4242 4242 4242");
  const lines = box.locator(".bl-order-summary");
  await expect(lines.getByText("Processing fee", { exact: true })).toBeVisible();
  await expect(lines.getByText("$44.89")).toBeVisible();
  await expect(lines.getByText("Total due")).toBeVisible();
  await expect(lines.getByText("$1,477.39")).toBeVisible();
  await expect(box.getByRole("button", { name: "Pay $1,477.39" })).toBeVisible();
  await expect(box.getByText("Credit cards include a processing fee. Debit cards and bank payments do not.")).toBeVisible();
  expect(sent.pay).toEqual([]);
  expect(sent.quote[0]).toMatchObject({ paymentMethod: "tok_visa" });

  await box.getByRole("button", { name: "Pay $1,477.39" }).click();
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay).toEqual([{ type: "card", token: "tok_visa", key: expect.any(String), acceptedTotalCents: TOTAL, acceptedSurchargeCents: FEE, feeTermsVersion: "card-surcharge" }]);
  const receipt = page.locator(".bl-invoice");
  await expect(receipt.getByText("Card processing fee $44.89")).toBeVisible();
  await expect(receipt.getByText("Total $1,477.39")).toBeVisible();
  await expect(page.getByText("platform", { exact: false })).toHaveCount(0);
  await expect(page.getByText("$14.32")).toHaveCount(0);
});

test("a debit card quote with no fee pays in one step and shows no fee line", async ({ page }) => {
  const { sent, box } = await openPay(page, "credit");
  await fillCard(box, "4000 0566 5566 5556");
  await expect.poll(() => sent.quote.length).toBeGreaterThan(0);
  await expect(box.getByRole("button", { name: "Pay $1,432.50" })).toBeVisible();
  await expect(box.locator(".bl-order-summary").getByText("$0.00")).toBeVisible();
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.quote[0]).toMatchObject({ paymentMethod: "tok_visa_debit" });
  expect(sent.pay).toHaveLength(1);
});

test("a bank payment shows no card fee", async ({ page }) => {
  const { sent, box } = await openPay(page, "credit");
  await box.getByRole("radio", { name: "Bank account (ACH)" }).click();
  await expect(box.getByRole("button", { name: "Pay $1,432.50" })).toBeVisible();
  await box.getByLabel("Account holder").fill("Joe Jones");
  await box.getByLabel("Routing number").fill("110000000");
  await box.getByLabel("Account number").fill("000123456789");
  await expect(box.locator(".bl-order-summary").getByText("Total due")).toBeVisible();
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByText("Your bank payment is on its way.").or(box.getByText("Paid. Thank you."))).toBeVisible();
  expect(sent.quote.some((row) => (row as { paymentMethod?: string }).paymentMethod === "btok_ok")).toBe(true);
  expect(sent.pay).toHaveLength(1);
});

test("collecting false keeps the invoice total and pays without a fee line", async ({ page }) => {
  const { sent, box } = await openPay(page, "off");
  await fillCard(box, "4242 4242 4242 4242");
  await expect.poll(() => sent.quote.length).toBeGreaterThan(0);
  await expect(box.getByRole("button", { name: "Pay $1,432.50" })).toBeVisible();
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay).toHaveLength(1);
});

test("a missing quote route pays the invoice the way the page did before", async ({ page }) => {
  const { sent, box } = await openPay(page, "missing");
  await fillCard(box, "4242 4242 4242 4242");
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  await expect(box.locator(".bl-fee-lines")).toHaveCount(0);
  expect(sent.quote).toEqual([]);
  expect(sent.pay).toEqual([{ type: "card", token: "tok_visa", key: expect.any(String) }]);
});

test("changing the card after a fee quote asks for the fee again", async ({ page }) => {
  const { sent, box } = await openPay(page, "credit");
  await fillCard(box, "4242 4242 4242 4242");
  await expect(box.getByRole("button", { name: "Pay $1,477.39" })).toBeVisible();
  await box.getByRole("radio", { name: "Card" }).click();
  await box.getByLabel("Card number").fill("4000 0566 5566 5556");
  await expect(box.getByRole("button", { name: "Pay $1,432.50" })).toBeVisible();
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay).toEqual([{ type: "card", token: "tok_visa_debit", key: expect.any(String) }]);
});
