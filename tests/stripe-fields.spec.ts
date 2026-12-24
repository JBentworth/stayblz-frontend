import { test, expect, type Page } from "@playwright/test";

// Stripe's card fields (src/components/billing/processor/StripeFields.tsx). Every API is mocked and Stripe.js is a
// stand-in served in place of js.stripe.com: these tests prove what the page asks Stripe for and what it sends to
// Stayblz's API, never a real card or a real Stripe account (the hand test in Stripe's sandbox does that).

const KEY = "pk_test_" + "Ab12".repeat(6);
const LIVE_KEY = "pk_live_" + "Ab12".repeat(6);
const STRIPE = { provider: "stripe", live: false, label: "Stripe", publishableKey: KEY, payoutBankInStayblz: false };

// `stall`: the fields never say they're ready (until __stripeReady()). `holdBank`: the bank's check waits for __bankDone().
type Plan = { submitErrors?: object[]; createErrors?: object[]; confirmErrors?: object[]; stall?: boolean; holdBank?: boolean };
type Call = [string, ...unknown[]];

// A stand-in for Stripe.js: it records every call in window.__stripeCalls and answers from window.__stripePlan.
const FAKE_STRIPE_JS = `(() => {
  const calls = (window.__stripeCalls = []);
  const plan = window.__stripePlan || {};
  let made = 0;
  const next = (list) => (list && list.length ? list.shift() : null);
  function Stripe(key) {
    calls.push(["Stripe", key]);
    return {
      elements(options) {
        calls.push(["elements", options]);
        return {
          create(type, options) {
            calls.push(["create", type, options]);
            const handlers = {};
            const element = {
              on(name, fn) { (handlers[name] = handlers[name] || []).push(fn); return element; },
              mount(node) {
                const box = document.createElement("div");
                box.setAttribute("data-fake-stripe", "");
                box.textContent = "Stripe's card fields";
                node.appendChild(box);
                const ready = () => (handlers.ready || []).forEach((fn) => fn({ elementType: "payment" }));
                window.__stripeReady = ready;
                if (!plan.stall) setTimeout(ready, 0);
                return element;
              },
              update(options) { calls.push(["element.update", options]); return element; },
              destroy() { calls.push(["destroy"]); },
            };
            return element;
          },
          async update(options) { calls.push(["elements.update", options]); },
          async submit() { calls.push(["submit"]); const error = next(plan.submitErrors); return error ? { error } : {}; },
        };
      },
      async createPaymentMethod(options) {
        calls.push(["createPaymentMethod", { params: options.params, withElements: !!options.elements }]);
        const error = next(plan.createErrors);
        return error ? { error } : { paymentMethod: { id: "pm_once" + String(++made).padStart(8, "0") } };
      },
      async confirmSetup(options) {
        calls.push(["confirmSetup", { clientSecret: options.clientSecret, confirmParams: options.confirmParams, redirect: options.redirect, withElements: !!options.elements }]);
        const error = next(plan.confirmErrors);
        return error ? { error } : { setupIntent: { status: "succeeded", payment_method: "pm_saved00000001" } };
      },
      async handleNextAction(options) {
        calls.push(["handleNextAction", options.clientSecret]);
        if (plan.holdBank) await new Promise((resolve) => (window.__bankDone = resolve));
        return { paymentIntent: { status: "succeeded" } };
      },
    };
  }
  Stripe.version = "endive";
  window.Stripe = Stripe;
})();`;

/** Serves the stand-in Stripe.js; `loads` counts requests to js.stripe.com, `fail` refuses them while true. */
async function fakeStripe(page: Page, plan: Plan = {}) {
  const state = { loads: 0, fail: false };
  await page.addInitScript((p) => Object.assign(window, { __stripePlan: p }), plan);
  await page.route("https://js.stripe.com/**", (route) => {
    state.loads++;
    if (state.fail) return route.abort("failed");
    return route.fulfill({ contentType: "application/javascript", body: FAKE_STRIPE_JS });
  });
  return state;
}
const stripeCalls = (page: Page) => page.evaluate(() => (window as unknown as { __stripeCalls?: Call[] }).__stripeCalls ?? []);
const callsNamed = async (page: Page, name: string) => (await stripeCalls(page)).filter((c) => c[0] === name);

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
  subtotal: 143250,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 143250,
  paid: 0,
  refunded: 0,
  due: 143250,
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
  lines: [{ id: "l1", category: "training", description: "Day rate, December", quantity: 30, unit: 4775, shareBps: 10000, taxable: false, amount: 143250, horseId: null, horseName: null, serviceOn: "2026-12-01", chargeId: null }],
  payments: [],
  ...over,
});
const payment = (status: string) => ({ id: "p1", status, amount: 143250, channel: "card", method: {}, refunded: 0, createdAt: "2026-12-10T12:00:00Z" });
const paid = { payment: payment("succeeded"), invoice: invoice({ status: "paid", paid: 143250, due: 0 }), paid: true };

/** A signed-out pay link whose server uses `processor`; returns the bodies posted to /pay and /check. */
async function payLink(page: Page, token: string, processor: object, opts: { allowCard?: boolean; needsCheck?: boolean } = {}) {
  const sent = { pay: [] as unknown[], check: [] as unknown[] };
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === `/api/pay/${token}`) return route.fulfill({ json: { invoice: invoice({ allowCard: opts.allowCard ?? true }), signedIn: false, canPayOnline: true, processor } });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor } });
    if (path === `/api/pay/${token}/pay`) {
      sent.pay.push(route.request().postDataJSON());
      if (opts.needsCheck)
        return route.fulfill({ status: 202, json: { payment: { ...payment("pending"), needsAction: true }, invoice: invoice(), paid: false, action: { type: "confirm", paymentId: "p1", clientSecret: "pi_3Abcdefgh12_secret_Zyxwvuts98" } } });
      return route.fulfill({ json: paid });
    }
    if (path === `/api/pay/${token}/payments/p1/check`) {
      sent.check.push(route.request().postDataJSON());
      return route.fulfill({ json: paid });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.goto(`/pay/${token}`);
  return { sent, box: page.getByRole("complementary", { name: "Payment" }) };
}

test("pay link with Stripe: Stripe's own card fields, only Stripe's card id is sent, a decline in plain words", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "dark"));
  await fakeStripe(page, { createErrors: [{ type: "card_error", code: "card_declined", decline_code: "stolen_card", message: "RAW STRIPE TEXT" }] });
  const { sent, box } = await payLink(page, "s".repeat(64), STRIPE);
  await expect(box.locator("[data-fake-stripe]")).toBeVisible();
  // Stayblz's own test-card fields are gone: the number is typed into Stripe's frame only.
  await expect(box.getByLabel("Card number")).toHaveCount(0);
  await box.getByLabel("Name on the card").fill("Joe Jones");
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByRole("alert")).toContainText("The card was declined. Try another card or contact your bank.");
  await expect(page.getByText("RAW STRIPE TEXT")).toHaveCount(0);
  expect(sent.pay).toEqual([]);
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  expect(sent.pay).toEqual([{ type: "card", token: "pm_once00000001", key: expect.any(String) }]);

  expect(await callsNamed(page, "Stripe")).toEqual([["Stripe", KEY]]);
  const [[, elements]] = await callsNamed(page, "elements");
  expect(elements).toMatchObject({ mode: "setup", currency: "usd", allowedPaymentMethodTypes: ["card"], paymentMethodCreation: "manual", locale: "en" });
  // Dark mode: Stripe's dark base with Stayblz's own green and text.
  expect(elements).toMatchObject({ appearance: { theme: "night", variables: { colorPrimary: "#5fe3a9", colorText: "#ecf5ef", colorBackground: "#0b1f14" } } });
  const [[, , options]] = await callsNamed(page, "create");
  expect(options).toMatchObject({ wallets: { applePay: "never", googlePay: "never", link: "never" }, fields: { billingDetails: { name: "never" } } });
  // Used once: Stripe must not ask to charge the card again later.
  expect(options).toMatchObject({ terms: { card: "never" } });
  expect(await callsNamed(page, "createPaymentMethod")).toEqual([
    ["createPaymentMethod", { params: { billing_details: { name: "Joe Jones" } }, withElements: true }],
    ["createPaymentMethod", { params: { billing_details: { name: "Joe Jones" } }, withElements: true }],
  ]);
  // Paying once never saves the card.
  expect(await callsNamed(page, "confirmSetup")).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("pay link with Stripe: a missing name or unfinished card is caught before anything is sent", async ({ page }) => {
  await fakeStripe(page, { submitErrors: [{ type: "validation_error", code: "incomplete_number", message: "RAW STRIPE TEXT" }] });
  const { sent, box } = await payLink(page, "t".repeat(64), STRIPE);
  await expect(box.locator("[data-fake-stripe]")).toBeVisible();
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByRole("alert")).toContainText("Check the card details: the form shows what to fix.");
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByRole("alert")).toContainText("Enter the name on the card.");
  await expect(box.getByLabel("Name on the card")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("RAW STRIPE TEXT")).toHaveCount(0);
  expect(await callsNamed(page, "createPaymentMethod")).toEqual([]);
  expect(sent.pay).toEqual([]);
});

test("pay link with Stripe: the bank's check (3-D Secure) runs in Stripe's own step, then the API says how it ended", async ({ page }) => {
  await fakeStripe(page, { holdBank: true });
  const { sent, box } = await payLink(page, "u".repeat(64), STRIPE, { needsCheck: true });
  await box.getByLabel("Name on the card").fill("Joe Jones");
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  // While the bank's window is open, nothing asks the API how it ended and nothing says paid.
  await expect.poll(async () => (await callsNamed(page, "handleNextAction")).length).toBe(1);
  await page.waitForTimeout(500);
  expect(sent.check).toEqual([]);
  await expect(box.getByRole("button", { name: "Paying…" })).toBeDisabled();
  await page.evaluate(() => (window as unknown as { __bankDone: () => void }).__bankDone());
  await expect(box.getByText("Paid. Thank you.")).toBeVisible();
  // No Stayblz test-mode stand-in for the bank, and no test answer sent: Stripe's answer is checked by the server.
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(await callsNamed(page, "handleNextAction")).toEqual([["handleNextAction", "pi_3Abcdefgh12_secret_Zyxwvuts98"]]);
  expect(sent.pay).toHaveLength(1);
  expect(sent.check).toEqual([{}]);
});

test("saving a card with Stripe: Stripe checks it first (setup), then only its id is saved; a declined check says why", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await fakeStripe(page, { confirmErrors: [{ type: "card_error", code: "card_declined", decline_code: "generic_decline", message: "RAW STRIPE TEXT" }] });
  const setups: unknown[] = [];
  const saved: unknown[] = [];
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/billing/overview")
      return route.fulfill({
        json: { settings: { mode: "test", enforcePaywalls: false }, provider: { name: "stripe", live: false }, processor: STRIPE, profile: null, methods: [], subscriptions: [], features: [], trialUsed: [], bills: [], autopay: [], billers: [], catalog: [] },
      });
    if (path === "/api/billing/methods/setup") {
      setups.push(req.postDataJSON());
      return route.fulfill({ json: { clientSecret: `seti_1Abcdefgh${setups.length}_secret_Qwertyuiop1` } });
    }
    if (path === "/api/billing/methods" && req.method() === "POST") {
      saved.push(req.postDataJSON());
      return route.fulfill({ json: { method: { id: "m2222222-2222-4222-8222-222222222222", type: "card", brand: "visa", last4: "4242", expMonth: 12, expYear: 2034, bankName: "", holderName: "Racing Member", test: true } } });
    }
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
  await page.goto("/billing/methods");
  // Stripe takes cards only for now, so nothing here promises a bank account.
  await expect(page.getByRole("heading", { name: "Cards", exact: true })).toBeVisible();
  await expect(page.getByText("Add a card to subscribe or pay bills.")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a payment method" });
  await expect(dialog.getByRole("heading", { name: "Add a card", exact: true })).toBeVisible();
  await expect(page.getByText(/bank account/i)).toHaveCount(0);
  await expect(dialog.locator("[data-fake-stripe]")).toBeVisible();
  // Kept for later charges: Stripe's own wording about that stays.
  const [[, , options]] = await callsNamed(page, "create");
  expect(options).not.toHaveProperty("terms");
  // Light mode: Stripe's light base with Stayblz's own green and text.
  const [[, elements]] = await callsNamed(page, "elements");
  expect(elements).toMatchObject({ appearance: { theme: "stripe", variables: { colorPrimary: "#0d9f74", colorText: "#0b1324", colorBackground: "#ffffff" } } });
  // Bank accounts aren't offered with Stripe yet.
  await expect(dialog.getByRole("radio", { name: "Bank account (ACH)" })).toHaveCount(0);

  await dialog.getByLabel("Name on the card").fill("Racing Member");
  await dialog.getByRole("button", { name: "Save card" }).click();
  await expect(dialog.getByRole("alert")).toContainText("The card was declined. Try another card or contact your bank.");
  await expect(page.getByText("RAW STRIPE TEXT")).toHaveCount(0);
  expect(saved).toEqual([]);
  await dialog.getByRole("button", { name: "Save card" }).click();
  await expect(dialog).toHaveCount(0);
  expect(setups).toEqual([{ type: "card" }, { type: "card" }]);
  expect(await callsNamed(page, "confirmSetup")).toEqual([
    ["confirmSetup", { clientSecret: "seti_1Abcdefgh1_secret_Qwertyuiop1", confirmParams: { payment_method_data: { billing_details: { name: "Racing Member" } } }, redirect: "if_required", withElements: true }],
    ["confirmSetup", { clientSecret: "seti_1Abcdefgh2_secret_Qwertyuiop1", confirmParams: { payment_method_data: { billing_details: { name: "Racing Member" } } }, redirect: "if_required", withElements: true }],
  ]);
  expect(saved).toEqual([{ type: "card", token: "pm_saved00000001", holderName: "Racing Member", makeDefault: true }]);
});

test("Stripe's fields follow a theme change without being drawn again", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await fakeStripe(page);
  const { box } = await payLink(page, "v".repeat(64), STRIPE);
  await expect(box.locator("[data-fake-stripe]")).toBeVisible();
  await box.getByLabel("Name on the card").fill("Joe Jones");
  // Another tab switches to dark mode (the same signal the theme switch sends).
  await page.evaluate(() => window.dispatchEvent(new StorageEvent("storage", { key: "stayblz.theme", newValue: "dark" })));
  await expect.poll(async () => (await callsNamed(page, "elements.update")).some((c) => JSON.stringify(c).includes('"night"'))).toBe(true);
  const updates = await callsNamed(page, "elements.update");
  expect(updates.at(-1)).toMatchObject(["elements.update", { appearance: { theme: "night", variables: { colorPrimary: "#5fe3a9" } } }]);
  expect(await callsNamed(page, "create")).toHaveLength(1);
  await expect(box.getByLabel("Name on the card")).toHaveValue("Joe Jones");
});

test("Stripe keys: live fields never load in test mode; a live site shows no test cards", async ({ page }) => {
  const stripe = await fakeStripe(page);
  const { sent, box } = await payLink(page, "w".repeat(64), { ...STRIPE, publishableKey: LIVE_KEY });
  await expect(box.getByText("Card payments aren't available right now. Try again later.")).toBeVisible();
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByRole("alert").filter({ hasText: "Card payments aren't available right now" }).first()).toBeVisible();
  expect(stripe.loads).toBe(0);
  expect(sent.pay).toEqual([]);

  const live = await payLink(page, "x".repeat(64), { ...STRIPE, live: true, publishableKey: LIVE_KEY });
  await expect(live.box.locator("[data-fake-stripe]")).toBeVisible();
  await expect(page.getByText("Test mode", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show Stripe test cards" })).toHaveCount(0);
});

test("Stripe test mode lists Stripe's test cards", async ({ page }) => {
  await fakeStripe(page);
  const { box } = await payLink(page, "y".repeat(64), STRIPE);
  await box.getByRole("button", { name: "Show Stripe test cards" }).click();
  await expect(box.getByText("4242 4242 4242 4242")).toBeVisible();
  await expect(box.getByText("The bank asks you to confirm (3-D Secure)")).toBeVisible();
});

test("Stripe.js that can't load says so honestly, and Try again loads it", async ({ page }) => {
  const stripe = await fakeStripe(page);
  stripe.fail = true;
  const { sent, box } = await payLink(page, "z".repeat(64), STRIPE);
  await expect(box.getByText("The card form couldn't load. Check your connection, then try again.")).toBeVisible();
  await box.getByRole("button", { name: "Pay $1,432.50" }).click();
  await expect(box.getByRole("alert").filter({ hasText: "The card form couldn't load" }).first()).toBeVisible();
  expect(sent.pay).toEqual([]);
  stripe.fail = false;
  await box.getByRole("button", { name: "Try again" }).click();
  await expect(box.locator("[data-fake-stripe]")).toBeVisible();
  // The form's own notice is gone (the page keeps its message about the earlier Pay click until the next one).
  await expect(box.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("Stripe's fields that stall offer Try again after 20 seconds, and still show if Stripe answers late", async ({ page }) => {
  await page.clock.install();
  await fakeStripe(page, { stall: true });
  const { sent, box } = await payLink(page, "r".repeat(64), STRIPE);
  await expect(box.locator("[data-fake-stripe]")).toBeAttached();
  await page.clock.runFor(15_000);
  await expect(box.getByText("Loading the secure card form…")).toBeVisible();
  await expect(box.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await page.clock.runFor(10_000);
  await expect(box.getByText("The card form couldn't load. Check your connection, then try again.")).toBeVisible();

  // Try again draws new fields, with a new 20 seconds.
  await box.getByRole("button", { name: "Try again" }).click();
  await expect(box.getByText("Loading the secure card form…")).toBeVisible();
  expect(await callsNamed(page, "create")).toHaveLength(2);
  await page.clock.runFor(25_000);
  await expect(box.getByRole("button", { name: "Try again" })).toBeVisible();

  // A very slow connection: Stripe answers after all.
  await page.evaluate(() => (window as unknown as { __stripeReady: () => void }).__stripeReady());
  await expect(box.locator("[data-fake-stripe]").last()).toBeVisible();
  await expect(box.getByRole("button", { name: "Try again" })).toHaveCount(0);
  // Fields that are ready stay ready.
  await page.clock.runFor(60_000);
  await expect(box.getByRole("button", { name: "Try again" })).toHaveCount(0);
  expect(sent.pay).toEqual([]);
});

for (const { name, processor, guestHint, signedHint, add } of [
  { name: "Stripe", processor: STRIPE, guestHint: 0, signedHint: 1, add: "Add a card or bank account" },
  { name: "the test processor", processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true }, guestHint: 1, signedHint: 1, add: "Add a card or bank account" },
])
  test(`a bill that takes cards and bank payments, with ${name}: only what can be paid online is offered`, async ({ page }) => {
    await fakeStripe(page);
    const token = "n".repeat(64);
    const out = await payLink(page, token, processor);
    await expect(out.box.getByText("The stable never sees your card number.")).toBeVisible();
    await expect(out.box.getByText("Bank transfers cost the stable less.")).toHaveCount(guestHint);
    if (guestHint === 0) await expect(out.box.getByText("Bank payments on this link need a Stayblz account.")).toBeVisible();

    // Signed in, the same bill offers saved cards or a new one.
    await page.route("**/api/auth/me", (route) => route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } }));
    await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [] } }));
    await page.route("**/api/billing/overview", (route) =>
      route.fulfill({
        json: { settings: { mode: "test", enforcePaywalls: false }, provider: { name: processor.provider, live: false }, processor, profile: null, methods: [], subscriptions: [], features: [], trialUsed: [], bills: [], autopay: [], billers: [], catalog: [] },
      }),
    );
    await page.goto(`/pay/${token}`);
    await expect(out.box.getByRole("radio", { name: add })).toBeChecked();
    await expect(out.box.getByText(add, { exact: true })).toBeVisible();
    await expect(out.box.getByText("Bank transfers cost the stable less.")).toHaveCount(signedHint);
  });

test("a bank-only bill with Stripe says bank payments aren't online yet, without loading Stripe", async ({ page }) => {
  const stripe = await fakeStripe(page);
  const { sent, box } = await payLink(page, "q".repeat(64), STRIPE, { allowCard: false });
  await expect(box.getByText("This bill takes bank payments only, and those can't be made online yet.")).toBeVisible();
  await expect(box.getByRole("button", { name: /Pay / })).toHaveCount(0);
  expect(stripe.loads).toBe(0);
  expect(sent.pay).toEqual([]);
});
