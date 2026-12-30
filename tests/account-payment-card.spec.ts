import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ billingPlans: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/billing/overview") {
      return json({
        settings: { mode: "test", enforcePaywalls: false },
        provider: { name: "test", live: false },
        profile: { name: "Owner", email: "owner@example.test", line1: "", line2: "", city: "", region: "", postal: "", country: "US", defaultMethodId: "card-1" },
        methods: [{ id: "card-1", type: "card", brand: "Visa", last4: "4242", expMonth: 12, expYear: 2030, bankName: "", holderName: "Owner", test: true }],
        subscriptions: [],
        features: [],
        trialUsed: [],
        bills: [],
        autopay: [],
        billers: [],
        catalog: [],
      });
    }
    return json({});
  });
}

test("account payment methods points at the one Billing page", async ({ page }) => {
  await mock(page);
  await page.goto("/account/payment");
  await expect(page.getByRole("heading", { name: "Payment methods" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open payment methods" })).toHaveAttribute("href", "/billing/methods");
});
