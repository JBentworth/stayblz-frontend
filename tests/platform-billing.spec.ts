import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

const catalog = {
  plans: [
    { key: "free", name: "Free", summary: "Stayblz for one person.", monthlyCents: 0, yearlyCents: 0, monthlyLabel: "$0", yearlyLabel: null, yearlyNote: null, allowances: { texts: 0, ai: 10, videoMinutes: 0, groupSize: 8 }, features: ["10 Stayblz AI drafts a month"] },
    { key: "pro", name: "Pro", summary: "For one owner or trainer.", monthlyCents: 1900, yearlyCents: 19000, monthlyLabel: "$19", yearlyLabel: "$190", yearlyNote: "About 2 months free", allowances: { texts: 50, ai: 100, videoMinutes: 30, groupSize: 25 }, features: ["50 texts a month", "100 Stayblz AI drafts a month"] },
    { key: "barn", name: "Barn", summary: "For a working barn.", monthlyCents: 4900, yearlyCents: 49000, monthlyLabel: "$49", yearlyLabel: "$490", yearlyNote: "About 2 months free", allowances: { texts: 300, ai: 500, videoMinutes: 120, groupSize: 80 }, features: ["Barn Assistant", "Texting included"] },
    { key: "association", name: "Association", summary: "For a horsemen's group.", monthlyCents: 14900, yearlyCents: 149000, monthlyLabel: "$149", yearlyLabel: "$1,490", yearlyNote: "About 2 months free", allowances: { texts: 1000, ai: 1000, videoMinutes: 300, groupSize: 500 }, features: ["Groups up to 500 members"] },
  ],
  overage: { textCents: 5, aiCents: 25 },
};

function status(over: Record<string, unknown> = {}) {
  return {
    enabled: true,
    catalog,
    plan: "pro",
    interval: "month",
    status: "active",
    cancelAtPeriodEnd: false,
    currentPeriodEnd: null,
    needsPlanConfirm: false,
    suggestedPlan: null,
    usage: {
      plan: "pro",
      periodLabel: "December 2026",
      texts: { kind: "texts", used: 42, included: 50, cap: 100, remaining: 8, overage: 0, overageCents: 0, label: "42 of 50 texts this month", atCap: false, warn: true },
      ai: { kind: "ai", used: 12, included: 100, cap: 200, remaining: 88, overage: 0, overageCents: 0, label: "12 of 100 AI drafts this month", atCap: false, warn: false },
      video: { kind: "video", used: 4, included: 30, cap: 60, remaining: 26, overage: 0, overageCents: 0, label: "4 of 30 video minutes this month", atCap: false, warn: false },
    },
    ...over,
  };
}

async function mock(page: Page, planStatus = status()) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.features.last", JSON.stringify({ billingPlans: true, usageBilling: true, paywalls: true }));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, statusCode = 200) => route.fulfill({ status: statusCode, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ billingPlans: true, usageBilling: true, paywalls: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/plans/status") return json(planStatus);
    if (path === "/api/plans/checkout") return json({ free: true, url: null });
    if (path === "/api/plans/portal") return json({ url: "https://billing.stripe.test/session" });
    if (path === "/api/billing/overview") {
      return json({
        settings: { mode: "test", enforcePaywalls: false },
        provider: { name: "test", live: false },
        processor: { provider: "test", live: false, label: "Test", publishableKey: null, payoutBankInStayblz: true },
        profile: { name: "Owner", email: "owner@example.test", line1: "", line2: "", city: "", region: "", postal: "", country: "US", defaultMethodId: "card-1" },
        methods: [{ id: "card-1", type: "card", brand: "Visa", last4: "4242", expMonth: 12, expYear: 2030, bankName: "", holderName: "Owner", test: true }],
        subscriptions: [],
        features: [],
        trialUsed: [],
        bills: [],
        autopay: [],
        billers: [{ stableId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", stableName: "Bishop Racing" }],
        catalog: [],
        hasPaymentMethodOnFile: true,
      });
    }
    return json({});
  });
}

async function shot(page: Page, name: string) {
  await mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}`, fullPage: false, animations: "disabled" });
}

async function clearOfPhoneChrome(page: Page, locator: ReturnType<Page["locator"]>) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  const tab = page.locator(".gx-tabbar");
  const tabBox = (await tab.count()) ? await tab.boundingBox() : null;
  const orb = page.locator(".ai-orb");
  const orbBox = (await orb.count()) ? await orb.boundingBox() : null;
  if (!box) throw new Error("The element to check is not on screen.");
  if (tabBox && box.y + box.height > tabBox.y - 20) {
    await locator.evaluate((node, gap) => {
      const tab = document.querySelector(".gx-tabbar");
      const limit = tab ? tab.getBoundingClientRect().top - gap : window.innerHeight - gap;
      const bottom = node.getBoundingClientRect().bottom;
      if (bottom > limit) window.scrollBy(0, bottom - limit + 8);
    }, 20);
  }
  const again = await locator.boundingBox();
  const tabAgain = (await tab.count()) ? await tab.boundingBox() : null;
  if (!again) throw new Error("The element to check left the screen.");
  if (tabAgain && again.y + again.height > tabAgain.y - 16) throw new Error("Content is still under the phone tab bar.");
  const textRight = await locator.evaluate((node) => {
    const texts = [...node.querySelectorAll("h2, h3, p, strong, span, li, button, a")];
    return texts.reduce((max, el) => Math.max(max, el.getBoundingClientRect().right), node.getBoundingClientRect().left);
  });
  if (orbBox && textRight > orbBox.x - 2 && again.y + again.height > orbBox.y - 2 && again.y < orbBox.y + orbBox.height) {
    throw new Error("Text is still under the floating AI button.");
  }
}

test("plan picker, usage meter, and payment methods at 1280 and 390", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/billing/plans");
  await expect(page.getByRole("heading", { name: "Choose a plan" })).toBeVisible();
  await expect(page.getByText("42 of 50 texts")).toBeVisible();
  await expect(page.getByText("2026-12-01")).toHaveCount(0);
  await shot(page, "plan-picker-1280.png");
  await shot(page, "usage-meter-1280.png");

  await page.goto("/billing/methods");
  await expect(page.getByRole("heading", { name: "Payment methods" })).toBeVisible();
  await expect(page.getByText("Default", { exact: true })).toBeVisible();
  await expect(page.getByRole("switch", { name: /Autopay/ })).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await shot(page, "payment-methods-1280.png");
  await page.getByRole("button", { name: "Add a payment method" }).click();
  await expect(page.getByRole("heading", { name: "Add a payment method" })).toBeVisible();
  await expect(page.getByText("Apple Pay, Google Pay, Link, cards, and US bank accounts can all be saved here.")).toBeVisible();
  await shot(page, "add-card-sheet-1280.png");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/billing/plans");
  await expect(page.getByRole("heading", { name: "My bills & plans" })).toBeVisible();
  await expect(page.getByText("42 of 50 texts")).toBeVisible();
  const planCard = page.getByRole("heading", { name: "This month" }).locator("xpath=ancestor::section[1]");
  const planBox = await planCard.boundingBox();
  if (!planBox || planBox.width < 340) throw new Error("The usage card is not full width.");
  await shot(page, "plan-picker-390.png");
  await clearOfPhoneChrome(page, page.getByRole("heading", { name: "This month" }).locator("xpath=ancestor::section[1]"));
  await shot(page, "usage-meter-390.png");
  await page.goto("/billing/methods");
  await expect(page.getByRole("heading", { name: "Payment methods" })).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByText("Default", { exact: true })).toBeVisible();
  await clearOfPhoneChrome(page, page.getByText("Full card numbers and security codes are never stored."));
  await shot(page, "payment-methods-390.png");
  await clearOfPhoneChrome(page, page.getByRole("switch", { name: /Autopay/ }));
  await shot(page, "payment-methods-autopay-390.png");
  await page.getByRole("button", { name: "Add a payment method" }).click();
  await expect(page.getByLabel("Name on the card")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save card" })).toBeVisible();
  await page.getByRole("button", { name: "Save card" }).scrollIntoViewIfNeeded();
  await shot(page, "add-card-sheet-390.png");
});

test("cap prompt asks the member to upgrade", async ({ page }) => {
  const capped = status({
    usage: {
      plan: "pro",
      periodLabel: "December 2026",
      texts: { kind: "texts", used: 100, included: 50, cap: 100, remaining: 0, overage: 50, overageCents: 250, label: "100 of 50 texts this month", atCap: true, warn: true },
      ai: { kind: "ai", used: 12, included: 100, cap: 200, remaining: 88, overage: 0, overageCents: 0, label: "12 of 100 AI drafts this month", atCap: false, warn: false },
      video: { kind: "video", used: 4, included: 30, cap: 60, remaining: 26, overage: 0, overageCents: 0, label: "4 of 30 video minutes this month", atCap: false, warn: false },
    },
  });
  await mock(page, capped);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/billing/plans");
  await expect(page.getByRole("heading", { name: "This month's limit is reached" })).toBeVisible();
  await expect(page.getByRole("link", { name: "See plans" })).toBeVisible();
  await shot(page, "cap-prompt-1280.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await clearOfPhoneChrome(page, page.getByText("26 left"));
  await shot(page, "cap-prompt-390.png");
});

test("legacy consent asks to confirm and does not charge", async ({ page }) => {
  await mock(page, status({ needsPlanConfirm: true, suggestedPlan: "pro", plan: "free" }));
  await page.goto("/billing/plans");
  await expect(page.getByRole("heading", { name: "Confirm your plan" })).toBeVisible();
  await expect(page.getByText("Nothing has been charged.")).toBeVisible();
});
