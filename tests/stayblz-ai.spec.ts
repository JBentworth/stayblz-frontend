import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const admin = { id: "admin", username: "admin", displayName: "Barn Owner", role: "admin" };
const consentText = "I agree Stayblz bills Stayblz AI at $19/month for 100 runs, then $0.25 a run. I can cancel anytime.";

function status(extra: Record<string, unknown> = {}) {
  return {
    available: true,
    configured: true,
    subscribed: false,
    complimentary: false,
    hasConsent: false,
    hasPaymentMethod: true,
    consentVersion: "2026-12-18",
    consentText,
    priceCents: 1900,
    includedRuns: 100,
    overageCents: 25,
    ...extra,
  };
}

const usage = {
  used: 12,
  included: 100,
  remaining: 88,
  overage: 3,
  cycle: "Dec 2026",
  byFeature: [
    { feature: "barn-copilot", runs: 4 },
    { feature: "sale-hip", runs: 2 },
  ],
};

async function install(page: Page, mode: "gate" | "pay" | "suite" | "missing" | "unconfigured") {
  const consentPosts: unknown[] = [];
  const runs: { path: string; body: unknown }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: mode === "suite" || mode === "unconfigured" ? admin : member } });
    }
    if (path === "/api/ai/status") {
      if (mode === "missing") return route.fulfill({ status: 404, json: { error: "Not found" } });
      if (mode === "pay") return route.fulfill({ json: status({ hasPaymentMethod: false }) });
      if (mode === "suite") return route.fulfill({ json: status({ complimentary: true, hasConsent: true, subscribed: true, usage }) });
      if (mode === "unconfigured") return route.fulfill({ json: status({ complimentary: true, hasConsent: true, subscribed: true, configured: false }) });
      return route.fulfill({ json: status() });
    }
    if (path === "/api/ai/usage") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/ai/consent" && method === "POST") {
      consentPosts.push(route.request().postDataJSON());
      if (mode === "pay") return route.fulfill({ status: 402, json: { code: "PAYMENT_METHOD_REQUIRED", error: "Add a card or bank account." } });
      return route.fulfill({ json: status({ subscribed: true, hasConsent: true, usage: { used: 0, included: 100, remaining: 100, overage: 0, byFeature: [] } }) });
    }
    if (path.startsWith("/api/ai/") && method === "POST") {
      runs.push({ path, body: route.request().postDataJSON() });
      if (mode === "unconfigured") return route.fulfill({ status: 503, json: { code: "ai_unavailable", error: "The model key is not configured." } });
      if (path === "/api/ai/sale-hip") {
        return route.fulfill({ json: { summary: "Hip 12 is a filly by the sire named on the page.", sections: [{ label: "Page", body: "Consignor was sent with the request." }] } });
      }
      if (path === "/api/ai/note-to-invoice") {
        return route.fulfill({ json: { lines: [{ description: "Board", quantity: 1, unitCents: 9500 }] } });
      }
      return route.fulfill({ json: { summary: "Barn note from the question you sent." } });
    }
    return route.fulfill({ json: {} });
  });
  return { consentPosts, runs };
}

async function tapsAndOverflow(page: Page) {
  const box = await page.evaluate(() => {
    const doc = document.documentElement;
    const small: string[] = [];
    const nodes = document.querySelectorAll<HTMLElement>(".ai-page button, .ai-page a, .ai-ask, .ai-drawer button, .ai-drawer a");
    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.width < 44 || rect.height < 44) small.push(`${el.innerText.replace(/\s+/g, " ").trim().slice(0, 48)} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, small };
  });
  expect(box.overflow, box.small.join("\n")).toBeLessThanOrEqual(1);
  expect(box.small, box.small.join("\n")).toEqual([]);
}

test("the paywall shows $19/month, 100 runs, and $0.25, then records consent", async ({ page }) => {
  const api = await install(page, "gate");
  await page.goto("/ai");
  await expect(page.getByRole("heading", { name: "Stayblz AI", level: 1 })).toBeVisible();
  await expect(page.locator(".ai-price")).toHaveText("$19/month");
  await expect(page.getByText(/100 Stayblz AI runs each month/)).toBeVisible();
  await expect(page.getByText(/\$0\.25 each\. Cancel anytime\./)).toBeVisible();
  await expect(page.locator(".ai-lede")).not.toContainText("$");
  await expect(page.getByRole("link", { name: "Stayblz AI", exact: true }).first()).not.toContainText("$");
  const ask = page.getByRole("button", { name: "Ask Stayblz AI" });
  await expect(ask).not.toContainText("$");
  await ask.click();
  const locked = page.getByRole("dialog", { name: "Barn Copilot" });
  await expect(locked.locator(".ai-price")).toHaveText("$19/month");
  await expect(locked.getByText(/\$0\.25 a run/)).toBeVisible();
  await locked.getByRole("button", { name: "Close", exact: true }).click();
  for (const name of ["Barn Copilot", "Sale Hip Analyzer", "Stallion Match", "Race Briefing", "Note-to-Invoice Draft", "Listing & Syndicate Writer"]) {
    await expect(page.getByText(name).first()).toBeVisible();
  }
  const start = page.getByRole("button", { name: "Start Stayblz AI" });
  await expect(start).toBeDisabled();
  await expect(page.locator(".ai-page .ai-go")).toHaveCount(1);
  await page.getByRole("checkbox", { name: /I agree to the Stayblz AI terms/ }).click();
  await start.click();
  await expect.poll(() => api.consentPosts).toEqual([{ accepted: true, consentVersion: "2026-12-18" }]);
  await expect(page.getByRole("tab", { name: "Barn Copilot" })).toBeVisible();
  await expect(page.getByText("0 / 100 runs used this cycle")).toBeVisible();
});

test("a 402 sends the member to add a card and back to Stayblz AI", async ({ page }) => {
  await install(page, "pay");
  await page.goto("/ai");
  const add = page.getByRole("link", { name: "Add a card or bank account" });
  await expect(add).toHaveAttribute("href", "/billing/methods?returnTo=/ai");
  await expect(page.locator(".ai-page .ai-go")).toHaveCount(1);
  await add.click();
  await expect(page).toHaveURL(/\/billing\/methods\?returnTo=/);
  expect(decodeURIComponent(page.url())).toContain("returnTo=/ai");
});

test("consent that returns 402 leaves for billing", async ({ page }) => {
  const api = await install(page, "gate");
  await page.route("**/api/ai/consent", (route) => {
    api.consentPosts.push(route.request().postDataJSON());
    return route.fulfill({ status: 402, json: { code: "PAYMENT_METHOD_REQUIRED", error: "Add a card or bank account." } });
  });
  await page.goto("/ai");
  await page.getByRole("checkbox", { name: /I agree to the Stayblz AI terms/ }).click();
  await page.getByRole("button", { name: "Start Stayblz AI" }).click();
  await expect.poll(() => api.consentPosts.length).toBe(1);
  await expect(page).toHaveURL(/\/billing\/methods\?returnTo=/);
  expect(decodeURIComponent(page.url())).toContain("returnTo=/ai");
});

test("complimentary access skips the paywall and shows the usage meter", async ({ page }) => {
  const api = await install(page, "suite");
  await page.goto("/ai");
  await expect(page.getByText("Complimentary access").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
  await expect(page.getByText("12 / 100 runs used this cycle")).toBeVisible();
  await expect(page.getByText("88 included runs left")).toBeVisible();
  await expect(page.getByText("3 overage runs")).toBeVisible();
  await expect(page.locator(".ai-page")).not.toContainText("$");
  await expect(page.getByRole("button", { name: "Ask Stayblz AI" })).not.toContainText("$");
  await expect(page.getByText("Barn Copilot").first()).toBeVisible();
  await expect(page.getByText("4").first()).toBeVisible();
  await page.getByRole("tab", { name: "Sale Hip Analyzer" }).click();
  await expect(page.getByText("Not checked")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Hip", exact: true }).fill("12");
  await page.getByRole("textbox", { name: "Horse", exact: true }).fill("Sample Filly");
  await page.getByRole("button", { name: "Run Stayblz AI" }).click();
  await expect.poll(() => api.runs.length).toBe(1);
  expect(api.runs[0].path).toBe("/api/ai/sale-hip");
  expect(api.runs[0].body).toMatchObject({ hip: "12", horse: "Sample Filly" });
  await expect(page.getByText("Not checked")).toBeVisible();
  await expect(page.getByText("Hip 12 is a filly by the sire named on the page.")).toBeVisible();
  await expect(page.getByText("Northern Ledger")).toHaveCount(0);
});

test("a missing model key stays pending and does not invent a draft", async ({ page }) => {
  await install(page, "unconfigured");
  await page.goto("/ai");
  await expect(page.getByText("The Stayblz AI model key isn't configured yet. Nothing was generated.").first()).toBeVisible();
  await page.getByRole("textbox", { name: "Ask", exact: true }).fill("Who is in barn 4?");
  await page.getByRole("button", { name: "Run Stayblz AI" }).click();
  await expect(page.getByText("The Stayblz AI model key isn't configured yet. Nothing was generated.")).toHaveCount(2);
  await expect(page.getByText("Not checked")).toHaveCount(0);
});

test("the server without Stayblz AI stays empty", async ({ page }) => {
  await install(page, "missing");
  await page.goto("/ai");
  await expect(page.getByRole("heading", { name: "Stayblz AI isn't on this server yet" })).toBeVisible();
  await expect(page.getByText("No sample answers are shown.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
});

test("Ask Stayblz AI opens the copilot, and the hub fits light and dark", async ({ page }) => {
  await install(page, "suite");
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Stayblz AI", exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Barn Copilot" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("Complimentary access")).toBeVisible();
  await expect(drawer).not.toContainText("$");
  await drawer.getByRole("textbox", { name: "Ask", exact: true }).fill("Which horses shipped?");
  await drawer.getByRole("button", { name: "Run Stayblz AI" }).click();
  await expect(drawer.getByText("Not checked")).toBeVisible();
  await expect(drawer.getByText("Barn note from the question you sent.")).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);

  await page.goto("/ai");
  for (const theme of ["light", "dark"] as const) {
    if (theme === "dark") await page.getByRole("switch", { name: "Dark mode" }).click();
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 });
      await expect(page.getByRole("heading", { name: "Stayblz AI", level: 1 })).toBeVisible();
      await tapsAndOverflow(page);
    }
  }
});
