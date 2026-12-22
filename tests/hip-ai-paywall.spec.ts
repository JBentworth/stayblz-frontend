import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const sale = { id: "sale-paywall", name: "Keeneland January", house: "Keeneland", breed: "thoroughbred", year: 2026, start_date: "2026-01-12", end_date: "2026-01-14", hip_count: 2 };
const hips = [
  { id: "hip-1", hip: "12", horse_name: "Daybreak", foaling_year: 2025, sex: "colt", color: "bay", sire: "Sire", dam: "Dam", damsire: "Damsire", consignor: "Farm" },
  { id: "hip-2", hip: "13", horse_name: "Night Watch", foaling_year: 2025, sex: "filly", color: "chestnut", sire: "Sire", dam: "Dam", consignor: "Farm" },
];

const analysis = {
  pedigreePageRundown: "Daybreak is a bay colt.",
  raceRecord: "Unraced.",
  sireAndFee: "Sire stands for $25,000.",
  dams: "Dam is a winner.",
  estimatedValue: "$18,000-$24,000",
  estimatedValueWhy: ["Family sales support the range."],
  familySalesHistory: [{ horse: "Dam", relation: "dam", sale: "Keeneland", year: "2024", price: "$40,000", sourced: true }],
  source: "gemini",
  jobStatus: "done",
  pendingSections: [],
};

async function mock(page: Page) {
  let freeLeft = 15;
  let hipCredits = 0;
  let balance = 0;
  let unlocked = new Set<string>();
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { auctionCatalogReadable: true, hipAnalysisGemini: true, hipAiPaywall: true } });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: true, subscribed: true, hasConsent: true, configured: true } });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales: [sale], page: 0, pageSize: 100, more: false } });
    if (path === `/api/auction/sales/${sale.id}`) return route.fulfill({ json: { sale } });
    if (path === `/api/auction/sales/${sale.id}/hips`) return route.fulfill({ json: { hips, total: 2, page: 0, pageSize: 200 } });
    if (path === "/api/ai/hip-analysis/offer") {
      const hipId = url.searchParams.get("hipId") || "";
      const open = unlocked.has(hipId);
      const spent = hipId === "hip-2" && hipCredits < 1;
      return route.fulfill({
        json: {
          paywall: !open && spent,
          freeLeft: hipId === "hip-2" ? 0 : freeLeft,
          freeAvailable: hipId === "hip-2" ? false : freeLeft > 0,
          unlocked: open,
          freeLimit: 15,
          verified: true,
          priceCents: 99,
          packPriceCents: 799,
          packHips: 10,
          salePassCents: 999,
          monthPassCents: 999,
          salePass: false,
          savedCard: null,
          cardPrompt: null,
          hipCredits,
          balanceCents: balance,
          hipId,
          saleId: sale.id,
        },
      });
    }
    if (path === "/api/ai/hip-analysis" && req.method() === "POST") {
      const hipId = String(req.postDataJSON()?.hipId ?? "");
      if (!unlocked.has(hipId) && freeLeft > 0) {
        freeLeft -= 1;
        unlocked.add(hipId);
      }
      return route.fulfill({ json: analysis });
    }
    if (path === "/api/ai/hip-analysis/checkout") {
      return route.fulfill({ json: { publishableKey: "mock", clientSecret: "mock", paymentIntentId: "pi_mock", amountCents: 799 } });
    }
    if (path === "/api/ai/hip-analysis/checkout/confirm") {
      hipCredits += 10;
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/api/ai/hip-analysis/purchase") {
      const hipId = String(req.postDataJSON()?.hipId ?? "");
      hipCredits -= 1;
      unlocked.add(hipId);
      return route.fulfill({ json: { held: true } });
    }
    if (path === "/api/notifications/settings") return route.fulfill({ json: { settings: { enabled: true, promptedAt: "2099-01-01T00:00:00Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path.startsWith("/api/auction/hips/")) return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: {} });
  });
}

test("free look, then a pack unlock, stays within two taps after the free analysis", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auctions/${sale.id}`);
  await page.getByRole("button", { name: /Daybreak/ }).click();
  await page.getByRole("button", { name: "Analyze Hip with AI" }).click();
  await expect(page.getByText("$18,000-$24,000")).toBeVisible();
  await expect(page.getByText("14 free AI looks left")).toHaveCount(0);

  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /Night Watch/ }).click();
  await page.getByRole("button", { name: "Analyze Hip with AI" }).click();
  await expect(page.getByRole("button", { name: "Pay $7.99 for 10 hips" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Unlimited pass · $9.99/month" })).toBeVisible();
  await page.getByRole("button", { name: "Pay $7.99 for 10 hips" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("$18,000-$24,000")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Hip unlocked." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});
