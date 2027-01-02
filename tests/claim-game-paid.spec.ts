import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const CARD = {
  id: "m1111111-1111-4111-8111-111111111111",
  type: "card",
  brand: "visa",
  last4: "4242",
  expMonth: 12,
  expYear: 2034,
  bankName: "",
  holderName: "Racing Member",
  test: true,
};

const pick = {
  id: "paid-1",
  horseName: "Paid Mode Claimer",
  track: "Sample Park",
  raceNumber: 7,
  raceDate: "2026-12-27",
  claimingPrice: 25000,
  claimingLabel: "CLAIM FOR $25,000",
  sex: "F",
};

function paidStatus(extra: Record<string, unknown> = {}) {
  return {
    available: true,
    hasAccess: false,
    hasConsent: true,
    hasPaymentMethod: true,
    complimentary: false,
    free: false,
    beta: false,
    planName: "Stayblz Claim Game",
    priceCents: 9900,
    priceFormatted: "$99/month",
    interval: "month",
    consentVersion: "claim-game-2026-12-17",
    consentText: "Stayblz Claim Game is $99/month, billed monthly.",
    billingReturnPath: "/billing/methods?returnTo=/claim-game",
    planId: "claim_game_pro",
    subscriptionStatus: null,
    catalogAmountCents: 9900,
    catalogAmountMatches: true,
    purchasable: true,
    ...extra,
  };
}

async function install(
  page: Page,
  options: {
    status: Record<string, unknown>;
    afterSubscribe?: Record<string, unknown>;
  },
) {
  let subscribed = false;
  const subscribeBodies: unknown[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/ai/status") return json({ available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true });
    if (path === "/api/pay/processor") return json({ processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } });
    if (path === "/api/claim-game/status") {
      if (subscribed && options.afterSubscribe) return json(options.afterSubscribe);
      return json(options.status);
    }
    if (path === "/api/claim-game/consent" && method === "POST") {
      return json({ ...options.status, hasConsent: true });
    }
    if (path === "/api/claim-game/picks") return json({ picks: [pick], nearMisses: [], updatedAt: "2026-12-27T18:00:00.000Z" });
    if (path === "/api/claim-game/board") return json({ tiers: [], totalEntries: 0 });
    if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/billing/overview") {
      return json({
        settings: { mode: "test", enforcePaywalls: false },
        provider: { name: "test", live: false },
        processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
        profile: { defaultMethodId: CARD.id },
        methods: [CARD],
        subscriptions: [],
        features: [],
        trialUsed: [],
        bills: [],
        autopay: [],
        billers: [],
        catalog: [],
      });
    }
    if (path === "/api/billing/subscriptions" && method === "POST") {
      subscribeBodies.push(route.request().postDataJSON());
      subscribed = true;
      return json({
        subscription: { id: "s-claim", status: "active", planId: "claim_game_pro", currentPeriodEnd: "2027-02-01T00:00:00Z" },
        payment: { id: "p-claim", status: "succeeded", amount: 9900 },
      }, 201);
    }
    return json({});
  });
  return { subscribeBodies };
}

test("free Claim Game stays open when status omits free", async ({ page }) => {
  await install(page, {
    status: {
      available: true,
      hasAccess: false,
      hasConsent: false,
      hasPaymentMethod: true,
      complimentary: false,
      planName: "Claim Game",
      priceCents: 9900,
      priceFormatted: "$99",
      interval: "month",
    },
  });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game", level: 1 })).toBeVisible();
  await expect(page.getByText("Claim Game is free right now while we refine it.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Top 20 Picks" })).toBeVisible();
  await expect(page.getByText("Paid Mode Claimer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Subscribe" })).toHaveCount(0);
  await expect(page.getByText("$99/month")).toHaveCount(0);
});

test("paid Claim Game stays locked until Subscribe succeeds", async ({ page }) => {
  const api = await install(page, {
    status: paidStatus(),
    afterSubscribe: paidStatus({ hasAccess: true, subscriptionStatus: "active" }),
  });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Subscribe to Claim Game" })).toBeVisible();
  await expect(page.getByText("Claim Game is $99/month. Subscribe to open the board, picks, and targets.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Top 20 Picks" })).toHaveCount(0);
  await expect(page.getByText("Paid Mode Claimer")).toHaveCount(0);
  await page.getByRole("button", { name: "Subscribe" }).click();
  const dialog = page.getByRole("dialog", { name: "Subscribe to Stayblz Claim Game" });
  await expect(dialog.getByText("Visa •••• 4242")).toBeVisible();
  await dialog.getByRole("button", { name: /Pay \$99\.00 and subscribe/ }).click();
  await expect.poll(() => api.subscribeBodies.length).toBe(1);
  expect(api.subscribeBodies[0]).toMatchObject({ planId: "claim_game_pro", methodId: CARD.id });
  await expect(page.getByRole("tab", { name: "Top 20 Picks" })).toBeVisible();
  await expect(page.getByText("Paid Mode Claimer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Subscribe" })).toHaveCount(0);
});

test("paid Claim Game with no catalog plan shows a message and does not crash", async ({ page }) => {
  await install(page, {
    status: paidStatus({ planId: null, purchasable: false }),
  });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Subscribe to Claim Game" })).toBeVisible();
  await expect(page.getByText("Claim Game isn't available to subscribe right now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Subscribe" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Top 20 Picks" })).toHaveCount(0);
});

test("paid Claim Game still asks for consent before the paywall", async ({ page }) => {
  await install(page, {
    status: paidStatus({ hasConsent: false, hasAccess: false }),
  });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Agree before Claim Game opens" })).toBeVisible();
  await expect(page.getByText("Stayblz Claim Game is $99/month, billed monthly.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unlock Claim Game" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Subscribe" })).toHaveCount(0);
});
