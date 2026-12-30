import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Quiet owner invite on the public pay page. Payment stays the main action.
// The pay token never goes on the signup URL, and signed-in members do not see the invite.

const TOKEN = "k7Qm2nX9pL4vR8wY3tZ1uA";
const SHOTS = "/opt/cursor/artifacts";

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
  ...over,
});

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Joe Jones",
  role: "member",
  profile: { firstName: "Joe", lastName: "Jones" },
};

const overview = {
  settings: { mode: "test", enforcePaywalls: false },
  provider: { name: "", live: false },
  profile: { name: "Joe Jones", email: "joe@example.test", line1: "", line2: "", city: "", region: "", postal: "", country: "US", defaultMethodId: null },
  methods: [],
  subscriptions: [],
  features: [],
  trialUsed: [],
  bills: [],
  autopay: [],
  billers: [],
  catalog: [],
};

async function mockPay(page: Page, opts: { signedIn?: boolean; paid?: boolean } = {}) {
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return opts.signedIn ? json({ user: member, passSeconds: 3600 }) : json({ user: null });
    }
    if (path === `/api/pay/${TOKEN}`) {
      const paid = !!opts.paid;
      return json({
        invoice: invoice(paid ? { status: "paid", paid: 1000, due: 0, paidAt: "2026-12-11T12:00:00Z" } : {}),
        signedIn: !!opts.signedIn,
        canPayOnline: true,
        processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
      });
    }
    if (path === `/api/pay/${TOKEN}/pay`) {
      return json({
        payment: { id: "p1", status: "succeeded", amount: 1000, channel: "card", method: {}, refunded: 0, createdAt: "2026-12-11T12:00:00Z" },
        invoice: invoice({ status: "paid", paid: 1000, due: 0, paidAt: "2026-12-11T12:00:00Z" }),
        paid: true,
      });
    }
    if (path === "/api/pay/processor") {
      return json({ processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } });
    }
    if (opts.signedIn) {
      if (path === "/api/features") return json({});
      if (path === "/api/workspaces") return json({ stables: [] });
      if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
      if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
      if (path === "/api/billing/overview") return json(overview);
      return json({});
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
}

async function fillCard(page: Page) {
  const box = page.getByRole("complementary", { name: "Payment" });
  await box.getByRole("radio", { name: "Card" }).click();
  await box.getByLabel("Card number").fill("4242 4242 4242 4242");
  await box.getByLabel("Expiry").fill("12/34");
  await box.getByLabel("Security code").fill("123");
  await box.getByLabel("Name on the card").fill("Joe Jones");
}

test("an unpaid guest sees a quiet account line, not a competing signup button", async ({ page }) => {
  await mockPay(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/pay/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Bishop Racing LLC" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay \$10\.00/ })).toBeVisible();
  await expect(page.getByText("Follow race entries and results free on Stayblz.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Join free" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign up" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Updates" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "FAQ" })).toHaveCount(0);
  await expect(page.getByText(/marketplace|trainer directory|other trainers|browse/i)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create a free Stayblz account" })).toHaveCount(0);
  const invite = page.locator(".bl-pay-invite");
  const pay = page.getByRole("button", { name: /Pay \$10\.00/ });
  const inviteTop = await invite.evaluate((el) => el.getBoundingClientRect().top);
  const payBottom = await pay.evaluate((el) => el.getBoundingClientRect().bottom);
  expect(inviteTop).toBeGreaterThan(payBottom);
});

test("paying shows a quiet account line even when the bill has no horse", async ({ page }) => {
  await mockPay(page);
  await page.goto(`/pay/${TOKEN}`);
  await fillCard(page);
  await page.getByRole("button", { name: /Pay \$10\.00/ }).click();
  await expect(page.getByText("Paid. Thank you.")).toBeVisible();
  await expect(page.getByText("Follow race entries and results free on Stayblz.")).toHaveCount(1);
  await expect(page.getByText(/receipts from|updates from this barn|Thunder/i)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Join free" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create a free Stayblz account" })).toHaveCount(0);
});

test("the signup link keeps the pay token off the address", async ({ page }) => {
  await mockPay(page);
  await page.goto(`/pay/${TOKEN}`);
  await page.getByRole("link", { name: "Join free" }).click();
  await expect(page).toHaveURL(/\/signup\/?$/);
  expect(page.url()).not.toContain(TOKEN);
  expect(page.url()).not.toContain("returnTo");
  await expect(page.getByRole("heading", { name: /Create|Sign up|account/i }).first()).toBeVisible();
});

test("a new account from the pay invite lands on Finish your profile", async ({ page }) => {
  const fresh = {
    id: "member-new",
    username: "mia@example.test",
    displayName: "Mia Archer",
    role: "member",
    email: "mia@example.test",
    emailVerified: true,
    profile: { firstName: "Mia", lastName: "Archer", country: "", racingRole: "" },
  };
  let sessionUser: typeof fresh | null = null;
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return sessionUser ? route.fulfill({ json: { user: sessionUser, passSeconds: 3600 } }) : route.fulfill({ json: { user: null } });
    }
    if (path === "/api/auth/signup") {
      sessionUser = fresh;
      return route.fulfill({ json: { requiresVerification: false, user: fresh } });
    }
    if (path === `/api/pay/${TOKEN}`) {
      return route.fulfill({
        json: {
          invoice: invoice(),
          signedIn: false,
          canPayOnline: true,
          processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
        },
      });
    }
    if (path === "/api/pay/processor") {
      return route.fulfill({ json: { processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } } });
    }
    if (sessionUser) {
      if (path === "/api/features") return route.fulfill({ json: {} });
      if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.goto(`/pay/${TOKEN}`);
  await page.getByRole("link", { name: "Join free" }).click();
  await page.getByLabel("First name", { exact: true }).fill("Mia");
  await page.getByLabel("Last name", { exact: true }).fill("Archer");
  await page.getByLabel("Email address", { exact: true }).fill("mia@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByLabel("Confirm password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }).check();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { name: "Finish your profile, Mia" })).toBeVisible();
  expect(page.url()).not.toContain(TOKEN);
});

test("a signed-in member does not see the owner invite", async ({ page }) => {
  await mockPay(page, { signedIn: true });
  await page.goto(`/pay/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Bishop Racing LLC" })).toBeVisible();
  await expect(page.getByText("Follow race entries and results free on Stayblz.")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Join free" })).toHaveCount(0);
});

test("a signed-in paid receipt keeps Billing and hides the invite", async ({ page }) => {
  await mockPay(page, { signedIn: true, paid: true });
  await page.goto(`/pay/${TOKEN}`);
  await expect(page.getByText("Paid. Thank you.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Billing" })).toBeVisible();
  await expect(page.getByText("Follow race entries and results free on Stayblz.")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Join free" })).toHaveCount(0);
});

test("phone and desktop screenshots of the unpaid bill and the paid receipt", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await mockPay(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/pay/${TOKEN}`);
  await expect(page.getByText("Follow race entries and results free on Stayblz.")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/pay-invite-unpaid-phone.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${SHOTS}/pay-invite-unpaid-desktop.png`, fullPage: true });
  await fillCard(page);
  await page.getByRole("button", { name: /Pay \$10\.00/ }).click();
  await expect(page.getByText("Paid. Thank you.")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/pay-invite-paid-desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/pay-invite-paid-phone.png`, fullPage: true });
});
