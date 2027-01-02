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
    { feature: "barn_copilot", runs: 4 },
    { feature: "sale_hip_analyze", runs: 2 },
    { feature: "invoice_draft", runs: 1 },
  ],
};

const runUsage = {
  creditsUsed: 13,
  creditsRemaining: 87,
  overageRuns: 3,
  includedCredits: 100,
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
    if (path === "/api/billing/overview") {
      return route.fulfill({ json: { plans: [], subscriptions: [], invoices: [], methods: [], catalog: [] } });
    }
    if (path === "/api/ai/status") {
      if (mode === "missing") return route.fulfill({ status: 404, json: { error: "Not found" } });
      if (mode === "pay") return route.fulfill({ json: status({ hasPaymentMethod: false }) });
      if (mode === "suite") return route.fulfill({ json: status({ complimentary: true, hasConsent: true, subscribed: true, usage }) });
      if (mode === "unconfigured") return route.fulfill({ json: status({ complimentary: true, hasConsent: true, subscribed: true, configured: false }) });
      return route.fulfill({ json: status() });
    }
    if (path === "/api/ai/usage") {
      if (mode === "suite") return route.fulfill({ json: { ...usage, used: runs.length ? 13 : 12, remaining: runs.length ? 87 : 88 } });
      return route.fulfill({ status: 404, json: { error: "Not found" } });
    }
    if (path === "/api/ai/consent" && method === "POST") {
      consentPosts.push(route.request().postDataJSON());
      if (mode === "pay") return route.fulfill({ status: 402, json: { code: "PAYMENT_METHOD_REQUIRED", error: "Add a card or bank account." } });
      return route.fulfill({ json: status({ subscribed: true, hasConsent: true, usage: { used: 0, included: 100, remaining: 100, overage: 0, byFeature: [] } }) });
    }
    if (path.startsWith("/api/ai/") && method === "POST") {
      runs.push({ path, body: route.request().postDataJSON() });
      if (mode === "unconfigured") return route.fulfill({ status: 503, json: { code: "ai_unavailable", error: "The model key is not configured." } });
      if (path === "/api/ai/sale-hip") {
        return route.fulfill({ json: { summary: "Hip 12 is a filly by the sire named on the page.", sections: [{ label: "Page", body: "Consignor was sent with the request." }], notChecked: ["damSire", "coveringSire"], usage: runUsage } });
      }
      if (path === "/api/ai/note-to-invoice") {
        return route.fulfill({ json: { lines: [{ description: "Board", quantity: 1, unitPriceCents: 9500 }], notChecked: ["horsesOnFile"], usage: runUsage } });
      }
      if (path === "/api/ai/stallion-match") {
        return route.fulfill({
          json: {
            summary: "One stallion fits this mare.",
            matches: [{ stallionId: "stallion-1", stallionName: "Sample Sire", farm: "Sample Farm", studFeeCents: 500000, fitScore: 82, reasoning: ["Shared nick on the page"] }],
            notChecked: ["maxStudFeeDollars"],
            usage: runUsage,
          },
        });
      }
      return route.fulfill({ json: { summary: "Barn note from the question you sent.", usage: runUsage } });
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
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("dialog", { name: "Stayblz AI" })).toBeVisible();
  await page.goto("/billing");
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
  await page.goto("/billing?stayblzAi=1");
  await expect(page.locator(".ai-price")).toHaveText("$19/month");
  await expect(page.getByText(/100 Stayblz AI runs each month/)).toBeVisible();
  await expect(page.getByText(/\$0\.25 each\. Cancel anytime\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask Stayblz AI" })).not.toContainText("$");
  const ask = page.getByRole("button", { name: "Ask Stayblz AI" });
  await expect(ask).not.toContainText("$");
  await ask.click();
  const orb = page.getByRole("dialog", { name: "Stayblz AI" });
  await expect(orb).toBeVisible();
  await expect(orb.locator(".ai-price")).toHaveCount(0);
  await expect(orb.getByText(/\$19\/month/)).toHaveCount(0);
  await orb.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Drafts where you already work" })).toBeVisible();
  await expect(page.locator(".ai-points").getByText("Ask Stayblz AI")).toHaveCount(0);
  await expect(page.getByText("It does not pick a winner")).toHaveCount(0);
  await expect(page.getByText("Paid hip prices show before anything is spent")).toHaveCount(0);
  await expect(page.getByText("Listing & Syndicate Writer")).toHaveCount(0);
  const start = page.getByRole("button", { name: "Start Stayblz AI" });
  await expect(start).toBeDisabled();
  await expect(page.locator(".ai-page .ai-go")).toHaveCount(1);
  await page.getByRole("checkbox", { name: /I agree to the Stayblz AI terms/ }).click();
  await start.click();
  await expect.poll(() => api.consentPosts).toEqual([{ accepted: true, consentVersion: "2026-12-18" }]);
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
  await expect(page.getByText("0 / 100 runs used this cycle")).toHaveCount(0);
});

test("a 402 sends the member to add a card and back to Stayblz AI", async ({ page }) => {
  await install(page, "pay");
  await page.goto("/billing?stayblzAi=1");
  const add = page.getByRole("link", { name: "Add a card or bank account" });
  await expect(add).toHaveAttribute("href", "/billing/methods?returnTo=%2Fbilling%3FstayblzAi%3D1");
  await expect(page.locator(".ai-page .ai-go")).toHaveCount(1);
  await add.click();
  await expect(page).toHaveURL(/\/billing\/methods\?returnTo=/);
  expect(decodeURIComponent(page.url())).toContain("returnTo=/billing?stayblzAi=1");
});

test("consent that returns 402 leaves for billing", async ({ page }) => {
  const api = await install(page, "gate");
  await page.route("**/api/ai/consent", (route) => {
    api.consentPosts.push(route.request().postDataJSON());
    return route.fulfill({ status: 402, json: { code: "PAYMENT_METHOD_REQUIRED", error: "Add a card or bank account." } });
  });
  await page.goto("/billing?stayblzAi=1");
  await page.getByRole("checkbox", { name: /I agree to the Stayblz AI terms/ }).click();
  await page.getByRole("button", { name: "Start Stayblz AI" }).click();
  await expect.poll(() => api.consentPosts.length).toBe(1);
  await expect(page).toHaveURL(/\/billing\/methods\?returnTo=/);
  expect(decodeURIComponent(page.url())).toContain("returnTo=/billing?stayblzAi=1");
});

test("complimentary access skips the paywall and shows usage only near the limit", async ({ page }) => {
  await install(page, "suite");
  await page.goto("/billing");
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /12 \/ 100 runs used this cycle/ })).toBeVisible();
  await expect(page.locator(".ai-usage-detail").getByText("88 included runs left")).toBeVisible();
  await expect(page.getByText("3 overage runs")).toBeVisible();
  await expect(page.getByRole("button", { name: /Barn Copilot/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sale Hip Scout/ })).toHaveCount(0);
  await expect(page.getByText("sale_hip_analyze")).toHaveCount(0);
  await expect(page.getByText("invoice_draft")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ask Stayblz AI" })).not.toContainText("$");
});

test("a missing model key stays pending and does not invent a draft", async ({ page }) => {
  await install(page, "unconfigured");
  await page.goto("/ai?tool=stallion-match");
  await expect(page.getByRole("heading", { name: "Stallion Match" })).toBeVisible();
  await expect(page.getByText("The Stayblz AI model key isn't configured yet. Nothing was generated.").first()).toBeVisible();
  await expect(page.getByText("Not checked")).toHaveCount(0);
});

test("a consented member is not left on the paywall", async ({ page }) => {
  await install(page, "gate");
  await page.route("**/api/ai/status", (route) => route.fulfill({ json: status({ subscribed: true, consented: true, hasConsent: undefined }) }));
  await page.goto("/billing?stayblzAi=1");
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
});

test("note to invoice shows the line price and saves a draft without sending", async ({ page }) => {
  const posts: { path: string; body: unknown }[] = [];
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } }));
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } }));
  await page.route("**/api/workspace/billing/invoices", (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ json: { invoices: [] } });
    posts.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
    return route.fulfill({ json: { invoice: { id: "inv-draft", status: "draft" } } });
  });
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  await page.goto("/ai?tool=note-to-invoice");
  await expect(page).toHaveURL(/\/workspace\/billing\/invoices\/new/);
  await expect(page.getByRole("heading", { name: "Draft from a note" })).toBeVisible();
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByLabel(/Note to the client/).fill("Thank you");
  await page.getByRole("textbox", { name: "Working note" }).fill("Board for one day");
  await expect(page.getByLabel(/Note to the client/)).toHaveValue("Thank you");
  const draftPosts: unknown[] = [];
  await page.route("**/api/ai/note-to-invoice", (route) => {
    draftPosts.push(route.request().postDataJSON());
    return route.fulfill({ json: { lines: [{ description: "Board", quantity: 1, unitPriceCents: 9500 }], notChecked: ["horsesOnFile"], usage: runUsage } });
  });
  await page.getByRole("button", { name: "Add lines" }).click();
  await expect.poll(() => draftPosts).toEqual([{ note: "Board for one day", source: "barn-office" }]);
  await expect(page.locator("input[value='Board']")).toBeVisible();
  await expect(page.locator("input[value='95.00']")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Working note" })).toHaveValue("");
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("option", { name: "Sample Client" }).click();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect.poll(() => posts.length).toBe(1);
  expect(JSON.stringify(posts[0].body)).not.toContain("send");
  expect(posts[0].body).toMatchObject({ memo: "Thank you", lines: [{ description: "Board" }] });
});

test("drafted invoice lines keep the backend category instead of Training / day rate", async ({ page }) => {
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } }));
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  await page.route("**/api/ai/note-to-invoice", (route) =>
    route.fulfill({
      json: {
        items: [
          { description: "Board", quantity: 1, unitPriceCents: 9500, category: "board" },
          { description: "Grooming", quantity: 1, unitPriceCents: 2000, category: "grooming" },
          { description: "Refund", quantity: 1, unitPriceCents: -2500, category: "credit" },
        ],
        usage: runUsage,
      },
    }),
  );
  await page.goto("/workspace/billing/invoices/new?from=note");
  await page.getByRole("textbox", { name: "Working note" }).fill("Board, grooming, and a refund");
  await page.getByRole("button", { name: "Add lines" }).click();
  const types = page.getByLabel("Type");
  await expect(types).toHaveCount(3);
  await expect(types.nth(0)).toHaveValue("board");
  await expect(types.nth(1)).toHaveValue("other");
  await expect(types.nth(2)).toHaveValue("credit");
  await expect(page.locator(".bl-line-row").nth(2).getByLabel("Credit ($)")).toHaveValue("25.00");
});

test("the invoices list opens a new invoice with the note draft open", async ({ page }) => {
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } }));
  await page.route("**/api/workspace/billing/invoices", (route) => route.fulfill({ json: { invoices: [] } }));
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.goto("/workspace/billing/invoices");
  await expect(page.getByRole("link", { name: "AI Note-to-Invoice" })).toHaveCount(0);
  await page.getByRole("link", { name: "Draft from a note" }).click();
  await expect(page).toHaveURL(/\/workspace\/billing\/invoices\/new\?from=note/);
  await expect(page.getByRole("heading", { name: "Draft from a note" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /Note-to-Invoice|Stayblz AI/ })).toHaveCount(0);
});

test("a failed note draft keeps the working note, shows an inline error, and leaves existing lines alone", async ({ page }) => {
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } }));
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  let attempts = 0;
  await page.route("**/api/ai/note-to-invoice", (route) => {
    attempts += 1;
    if (attempts === 1) {
      return route.fulfill({ status: 503, json: { code: "ai_unavailable", error: "Stayblz AI couldn't finish that. Try again." } });
    }
    return route.fulfill({ json: { lines: [{ description: "Board", quantity: 1, unitPriceCents: 9500 }], usage: runUsage } });
  });
  await page.goto("/workspace/billing/invoices/new?from=note");
  await page.getByPlaceholder("Day rate, November").fill("Already typed");
  await page.getByRole("textbox", { name: "Working note" }).fill("Board for two days");
  await page.getByRole("button", { name: "Add lines" }).click();
  const alert = page.locator(".ai-draft-go").getByRole("alert");
  await expect(alert).toHaveText(/Stayblz AI is temporarily unavailable\. You can create the invoice manually\./);
  await expect(page.getByRole("button", { name: "Create the invoice manually" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Working note" })).toHaveValue("Board for two days");
  await expect(page.getByPlaceholder("Day rate, November")).toHaveValue("Already typed");
  await expect(page.getByText("The Stayblz AI model key isn't configured yet. Nothing was generated.")).toHaveCount(0);
  const button = page.getByRole("button", { name: "Add lines" });
  await expect(button).toBeEnabled();
  const buttonBox = await button.boundingBox();
  const alertBox = await alert.boundingBox();
  expect(buttonBox && alertBox && Math.abs(alertBox.y - buttonBox.y) < 48).toBeTruthy();
  await button.click();
  await expect(page.locator("input[value='Board']")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Description" }).first()).toHaveValue("Already typed");
  await expect(page.getByRole("textbox", { name: "Working note" })).toHaveValue("");
  await expect(alert).toHaveCount(0);
});

test("a 503 ai_unavailable does not mark Stayblz unreachable or drop the note after a remount", async ({ page }) => {
  await install(page, "suite");
  await page.route("**/api/health", (route) => route.fulfill({ status: 503, json: { ok: false } }));
  await page.route("**/api/workspaces", (route) =>
    route.fulfill({
      json: {
        stables: [
          { id: "stable-1", name: "Sample Barn", role: "owner" },
          { id: "stable-2", name: "Other Barn", role: "owner" },
        ],
      },
    }),
  );
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  await page.route("**/api/ai/note-to-invoice", (route) =>
    route.fulfill({ status: 503, json: { code: "ai_unavailable", error: "Stayblz AI couldn't finish that. Try again." } }),
  );
  await page.goto("/workspace/billing/invoices/new?from=note");
  await page.getByRole("textbox", { name: "Working note" }).fill("Board for two days");
  await page.getByRole("button", { name: "Add lines" }).click();
  await expect(page.locator(".ai-draft-go").getByRole("alert")).toHaveText(/Stayblz AI is temporarily unavailable\. You can create the invoice manually\./);
  await page.waitForTimeout(5000);
  await expect(page.getByText("Can't reach Stayblz")).toHaveCount(0);
  await page.getByRole("button", { name: /Current context, Sample Barn/ }).click();
  await page.getByRole("option", { name: "Other Barn" }).click();
  await expect(page.getByRole("button", { name: /Current context, Other Barn/ })).toBeVisible();
  await page.getByRole("button", { name: /Current context, Other Barn/ }).click();
  await page.getByRole("option", { name: "Sample Barn" }).click();
  await expect(page.getByRole("textbox", { name: "Working note" })).toHaveValue("Board for two days");
  await expect(page.locator(".ai-draft-go").getByRole("alert")).toHaveText(/Stayblz AI is temporarily unavailable\. You can create the invoice manually\./);
});

test("a generic 503 does not show the raw server error on the note draft", async ({ page }) => {
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } }));
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  await page.route("**/api/health", (route) => route.fulfill({ json: { ok: true } }));
  await page.route("**/api/ai/note-to-invoice", (route) => route.fulfill({ status: 503, json: { error: "database exploded" } }));
  await page.goto("/workspace/billing/invoices/new?from=note");
  await page.getByRole("textbox", { name: "Working note" }).fill("Board for two days");
  await page.getByRole("button", { name: "Add lines" }).click();
  await expect(page.locator(".ai-draft-go").getByRole("alert")).toHaveText(/Stayblz AI is temporarily unavailable\. You can create the invoice manually\./);
  await expect(page.getByText("database exploded")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create the invoice manually" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Working note" })).toHaveValue("Board for two days");
});

test("a workspace name change while the invoice loads does not reset the form", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.stables.admin", JSON.stringify([{ id: "stable-1", name: "LG Racing / Supreme Q Racing", role: "owner" }]));
    localStorage.setItem("stayblz.stable.admin", "stable-1");
  });
  await install(page, "suite");
  await page.route("**/api/workspaces", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return route.fulfill({ json: { stables: [{ id: "stable-1", name: "Supreme Q Racing", role: "owner" }] } });
  });
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  await page.goto("/workspace/billing/invoices/new?from=note");
  await expect(page.getByRole("button", { name: "Current context, LG Racing / Supreme Q Racing" })).toBeVisible();
  await page.getByRole("textbox", { name: "Working note" }).fill("Keep this note");
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByLabel(/Note to the client/).fill("Keep this memo");
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("option", { name: "Sample Client" }).click();
  await expect(page.getByRole("button", { name: "Current context, Supreme Q Racing" })).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole("textbox", { name: "Working note" })).toHaveValue("Keep this note");
  await expect(page.getByLabel(/Note to the client/)).toHaveValue("Keep this memo");
  await expect(page.getByRole("combobox", { name: "Bill to" })).toHaveValue("Sample Client");
});

test("Draft from a note loads clients and horses for the active stable", async ({ page }) => {
  const seen: { path: string; stable: string }[] = [];
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } }));
  await page.route("**/api/workspace/billing/clients", (route) => {
    seen.push({ path: "clients", stable: route.request().headers()["x-stayblz-stable"] ?? "" });
    return route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } });
  });
  await page.route("**/api/workspace/billing/horses", (route) => {
    seen.push({ path: "horses", stable: route.request().headers()["x-stayblz-stable"] ?? "" });
    return route.fulfill({ json: { horses: [{ id: "horse-1", name: "Night Wire", owners: [], billedBps: 0 }] } });
  });
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.goto("/workspace/billing/invoices/new?from=note");
  await expect(page.getByRole("heading", { name: "Draft from a note" })).toBeVisible();
  await expect(page.getByText("No clients yet")).toHaveCount(0);
  await expect(page.getByText("No horses in this stable yet")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await expect(page.getByRole("option", { name: "Sample Client" })).toBeVisible();
  await page.getByRole("combobox", { name: "Horse", exact: true }).click();
  await expect(page.getByRole("option", { name: "Night Wire" })).toBeVisible();
  expect(seen.some((row) => row.path === "clients" && row.stable === "stable-1")).toBe(true);
  expect(seen.some((row) => row.path === "horses" && row.stable === "stable-1")).toBe(true);
});

test("a plain new invoice stays collapsed, and ?from=note still opens the draft after that visit", async ({ page }) => {
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } }));
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("button", { name: "Draft from a note" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Draft from a note" })).toHaveCount(0);
  await page.goto("/workspace/billing/invoices/new?from=note");
  await expect(page.getByRole("heading", { name: "Draft from a note" })).toBeVisible();
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("button", { name: "Draft from a note" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Draft from a note" })).toHaveCount(0);
});

test("a remount while the note draft request is in flight still shows the later failure", async ({ page }) => {
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) =>
    route.fulfill({
      json: {
        stables: [
          { id: "stable-1", name: "Sample Barn", role: "owner" },
          { id: "stable-2", name: "Other Barn", role: "owner" },
        ],
      },
    }),
  );
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  await page.route("**/api/ai/note-to-invoice", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    return route.fulfill({ status: 503, json: { code: "ai_unavailable", error: "Stayblz AI couldn't finish that. Try again." } });
  });
  await page.goto("/workspace/billing/invoices/new?from=note");
  await page.getByRole("textbox", { name: "Working note" }).fill("Board for two days");
  await page.getByRole("button", { name: "Add lines" }).click();
  await expect(page.getByRole("button", { name: "Adding…" })).toBeVisible();
  await page.getByRole("button", { name: /Current context, Sample Barn/ }).click();
  await page.getByRole("option", { name: "Other Barn" }).click();
  await expect(page.getByRole("button", { name: /Current context, Other Barn/ })).toBeVisible();
  await page.getByRole("button", { name: /Current context, Other Barn/ }).click();
  await page.getByRole("option", { name: "Sample Barn" }).click();
  await expect(page.getByRole("textbox", { name: "Working note" })).toHaveValue("Board for two days");
  await expect(page.locator(".ai-draft-go").getByRole("alert")).toHaveText(/Stayblz AI is temporarily unavailable\. You can create the invoice manually\./);
});

test("a new invoice keeps the note draft collapsed and does not write the working note into the client memo", async ({ page }) => {
  await install(page, "suite");
  await page.route("**/api/workspaces", (route) => route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } }));
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [{ id: "client-1", name: "Sample Client" }] } }));
  await page.route("**/api/workspace/billing/overview", (route) => route.fulfill({ json: { bills: [], merchant: null } }));
  await page.route("**/api/workspace/billing/horses", (route) => route.fulfill({ json: { horses: [] } }));
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("button", { name: "Draft from a note" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Draft from a note" })).toHaveCount(0);
  await page.getByRole("button", { name: "Draft from a note" }).click();
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByLabel(/Note to the client/).fill("Please pay by Friday");
  await page.getByRole("textbox", { name: "Working note" }).fill("Rough barn note");
  await expect(page.getByLabel(/Note to the client/)).toHaveValue("Please pay by Friday");
});

test("the native app does not show the Stayblz AI purchase screen", async ({ page }) => {
  await install(page, "gate");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "StayblziOSApp" });
  });
  await page.goto("/billing?stayblzAi=1");
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
  await expect(page.getByText("This isn't available in the app.")).toBeVisible();
  await expect(page.getByText(/website/i)).toHaveCount(0);
});

test("stallion match shows the ranked card and open stallion", async ({ page }) => {
  const api = await install(page, "suite");
  await page.route("**/api/my-racing/race-watch", (route) =>
    route.fulfill({
      json: {
        horses: [
          { key: "mare-1", name: "Sample Mare" },
          { key: "mare-1b", name: "Sample Mare" },
          { key: "pending-1", name: "Pending" },
        ],
      },
    }),
  );
  await page.goto("/ai?tool=stallion-match");
  await expect(page.getByRole("button", { name: "Sample Mare" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Pending" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sample Mare" }).click();
  await page.getByRole("textbox", { name: "Sire", exact: true }).fill("Into Mischief");
  await page.getByRole("textbox", { name: "Broodmare sire", exact: true }).fill("Storm Cat");
  await page.getByRole("button", { name: "Run Stayblz AI" }).click();
  await expect.poll(() => api.runs.length).toBe(1);
  expect(api.runs[0].body).toMatchObject({ mare: "Sample Mare", mareSire: "Into Mischief", mareDamSire: "Storm Cat" });
  await expect(page.getByRole("heading", { name: "Sample Sire" })).toBeVisible();
  await expect(page.getByText("Sample Farm")).toBeVisible();
  await expect(page.getByText("Shared nick on the page")).toBeVisible();
  await expect(page.getByText("Max stud fee")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Stallion" })).toHaveAttribute("href", "/stallions/stallion-1");
  // Saving goes to the member's saved stallions, not to a list nothing shows.
  let savedStallion: unknown = null;
  await page.route("**/api/stallions/stallion-1/save", (route) => {
    savedStallion = route.request().postDataJSON();
    return route.fulfill({ json: { saved: true, saves: 1 } });
  });
  await page.getByRole("button", { name: "Save stallion" }).click();
  await expect(page.getByRole("link", { name: "Saved. See your saved stallions" })).toHaveAttribute("href", "/stallions?saved=1");
  expect(savedStallion).toEqual({ on: true });
  await expect(page.getByRole("heading", { name: /13 \/ 100 runs used this cycle/ })).toBeVisible();
  await page.getByRole("link", { name: "Open Stallion" }).click();
  await expect(page).toHaveURL(/\/stallions\/stallion-1/);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Sample Sire" })).toBeVisible();
  await expect(page.getByText("Shared nick on the page")).toBeVisible();
});

test("the server without Stayblz AI stays empty", async ({ page }) => {
  await install(page, "missing");
  await page.goto("/billing?stayblzAi=1");
  await expect(page.getByRole("heading", { name: "Stayblz AI is on the way" })).toBeVisible();
  await expect(page.getByText("Nothing runs until it is turned on.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toHaveCount(0);
});

async function openAssistant(page: Page, extra?: (path: string, method: string, body: unknown) => unknown) {
  const chats: { message: string; stableId?: string; barnId?: string }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const method = req.method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return json({ user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } });
    }
    if (path === "/api/features") return json({ barnAssistant: true });
    if (path === "/api/workspaces") {
      return json({
        stables: [
          { id: "barn-1", name: "Supreme Q Racing", role: "owner" },
          { id: "barn-2", name: "LG Racing", role: "owner" },
        ],
      });
    }
    if (path === "/api/ai/status") return json(status({ complimentary: true, hasConsent: true, subscribed: true }));
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") {
      return json({ reminders: [], items: [], migrationPending: false });
    }
    if (path === "/api/ai/assistant/chat/stream") return json({ error: "Not found", code: "route_not_found" }, 404);
    if (path === "/api/ai/assistant/chat") {
      const payload = (req.postDataJSON() ?? {}) as { message?: string; stableId?: string; barnId?: string };
      const message = typeof payload.message === "string" ? payload.message : "";
      chats.push({ message, stableId: payload.stableId, barnId: payload.barnId });
      const custom = extra?.(path, method, payload);
      if (custom) return json(custom);
      if (/supreme q racing/i.test(message) && /add/i.test(message)) {
        return json({
          threadId: "t-choice",
          messageId: "m-confirm",
          reply: "I can add Thunder to Supreme Q Racing after you confirm.",
          pendingAction: { id: "act-horse", title: "Add Thunder", summary: "Add Thunder to Supreme Q Racing.", confirmLabel: "Add horse" },
          speaker: "Stayblz AI",
        });
      }
      if (/add a horse/i.test(message)) {
        return json({
          threadId: "t-choice",
          messageId: "m-choice",
          reply: "You have more than one barn. Choose the barn first.",
          choices: [
            { label: "Supreme Q Racing", prompt: "Add a horse named Thunder to Supreme Q Racing", barnId: "barn-1" },
            { label: "LG Racing", prompt: "Add a horse named Thunder to LG Racing", barnId: "barn-2" },
          ],
          speaker: "Stayblz AI",
        });
      }
      return json({ threadId: "t-choice", messageId: "m-chat", reply: `You asked: ${message}`, speaker: "Stayblz AI" });
    }
    if (path === "/api/ai/assistant/actions/act-horse/confirm") return json({ ok: true });
    if (path === "/api/ai/assistant/actions/act-horse/cancel") return json({ ok: true });
    if (path === "/api/ai/assistant/feedback") return json({ ok: true });
    return json({});
  });
  return { chats };
}

test("barn choice pills send the follow-up prompt and then show a confirm card", async ({ page }) => {
  const api = await openAssistant(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Add a horse named Thunder");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("You have more than one barn. Choose the barn first.")).toBeVisible();
  const choices = drawer.getByRole("group", { name: "Quick choices" });
  await expect(choices.getByRole("button", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(choices.getByRole("button", { name: "LG Racing" })).toBeVisible();
  await choices.getByRole("button", { name: "Supreme Q Racing" }).click();
  await expect(drawer.getByRole("group", { name: "Confirm with Stayblz AI" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Add horse" })).toBeVisible();
  expect(api.chats.at(-1)?.message).toBe("Add a horse named Thunder to Supreme Q Racing");
  expect(api.chats.at(-1)?.barnId).toBe("barn-1");
  await drawer.getByRole("button", { name: "Add horse" }).click();
  await expect(drawer.getByRole("status", { name: "Confirmed" })).toBeVisible();
  await expect(drawer.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Add horse" })).toHaveCount(0);
});

test("assistant Markdown headings and lists render cleanly without unsolicited nav chips", async ({ page }) => {
  await openAssistant(page, (_path, _method, body) => {
    const message = typeof (body as { message?: string }).message === "string" ? (body as { message: string }).message : "";
    if (!/race day/i.test(message)) return null;
    return {
      threadId: "t-md",
      messageId: "m-md",
      reply: "## Race day\n\n**Bring water.** Then check the list.\n\n### Checklist\n\n- Hay\n- Tack\n\n1. Load the trailer\n2. Leave by 8",
      speaker: "Stayblz AI",
    };
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("What should I pack for race day?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.locator(".ai-orb-md h2")).toHaveText("Race day");
  await expect(drawer.locator(".ai-orb-md h3")).toHaveText("Checklist");
  await expect(drawer.locator(".ai-orb-md strong")).toHaveText("Bring water.");
  await expect(drawer.locator(".ai-orb-md ul li")).toHaveCount(2);
  await expect(drawer.locator(".ai-orb-md ol li")).toHaveCount(2);
  await expect(drawer.getByRole("group", { name: "Page links" })).toHaveCount(0);
  await expect(drawer.locator(".ai-orb-reply-chips")).toHaveCount(0);
});

test("Ask Stayblz AI opens the copilot, and the hub fits light and dark", async ({ page }) => {
  await install(page, "suite");
  await page.goto("/dashboard");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stayblz AI", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ask Stayblz AI" })).toBeVisible();
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await expect(drawer).toBeVisible();
  await expect(drawer).not.toContainText("$");
  await drawer.getByRole("button", { name: "What needs my attention today?" }).click();
  await expect(drawer.getByText("Barn note from the question you sent.")).toBeVisible();
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(drawer).toHaveCount(0);

  await page.goto("/billing");
  for (const theme of ["light", "dark"] as const) {
    if (theme === "dark") await page.getByRole("switch", { name: "Dark mode" }).click();
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 });
      await expect(page.getByRole("heading", { name: "My bills & plans" })).toBeVisible();
      await tapsAndOverflow(page);
    }
  }
});
