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

async function mock(page: Page, hip: "shadowed" | "saved" | "empty") {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/ai/hip-analysis/payment-method") {
      if (hip === "shadowed") {
        return json({ error: "That hip analysis is no longer available. Try again.", code: "hip_job_missing" }, 404);
      }
      if (method === "DELETE") return json({ ok: true });
      return json({ card: hip === "saved" ? { brand: "Visa", last4: "4242", wallet: "" } : null });
    }
    if (path === "/api/billing/overview") {
      return json({
        settings: { mode: "test", enforcePaywalls: false },
        provider: { name: "", live: false },
        profile: { name: "Owner", email: "owner@example.test", line1: "", line2: "", city: "", region: "", postal: "", country: "US", defaultMethodId: "card-1" },
        methods: hip === "shadowed" ? [{ id: "card-1", type: "card", brand: "Visa", last4: "4242", expMonth: 12, expYear: 2030, bankName: "", holderName: "Owner", test: true }] : [],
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

test("account payment shows the saved card when the hip payment route is shadowed", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page, "shadowed");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/account/payment");
  await expect(page.getByRole("heading", { name: "Payment method" })).toBeVisible();
  await expect(page.getByText("That hip analysis is no longer available. Try again.")).toHaveCount(0);
  await expect(page.getByText("Visa ···· 4242")).toBeVisible();
  await expect(page.getByText("No card saved.")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/account-payment-card-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/account-payment-card-390.png`, fullPage: true, animations: "disabled" });
});

test("account payment still reads the hip saved-card route when it answers", async ({ page }) => {
  await mock(page, "empty");
  await page.goto("/account/payment");
  await expect(page.getByText("No card saved.")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
