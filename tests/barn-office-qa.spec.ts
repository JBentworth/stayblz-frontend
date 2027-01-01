import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Ada Owner",
  role: "member",
  email: "ada@example.test",
  emailVerified: true,
  profile: { firstName: "Ada", lastName: "Owner", country: "US", racingRole: "owner" },
};

const supreme = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" };
const canales = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Canales Racing Stayblz", role: "owner" };

const overview = (name: string, paid30: number) => ({
  role: "owner",
  stableName: name,
  settings: { mode: "test", payoutDelayDays: 2, fees: {} },
  merchant: { status: "active", payouts_enabled: true },
  balance: { available: 960, pending: 0, gross: 1030, fees: 70, refunds: 0, paidOut: 0 },
  invoices: { drafts: 32, open: 1, openTotal: 1000, overdue: 0, overdueTotal: 0, paid30 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 2,
  recentPayments: [],
});

async function signedIn(page: Page, opts: { workspaces?: "ok" | "fail" | "hang"; stables?: typeof supreme[] } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.sessionHint", "in");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ barnAssistant: true, nominationsCalendar: true });
    if (path === "/api/workspaces") {
      if (opts.workspaces === "fail") return route.fulfill({ status: 503, json: { error: "Stayblz is taking too long to answer. Please try again in a moment." } });
      if (opts.workspaces === "hang") {
        await new Promise((resolve) => setTimeout(resolve, 8_000));
        return json({ stables: opts.stables ?? [supreme, canales] });
      }
      return json({ stables: opts.stables ?? [supreme] });
    }
    if (path === "/api/workspace/billing/overview") {
      const stable = route.request().headers()["x-stayblz-stable"];
      const name = stable === canales.id ? canales.name : supreme.name;
      return json(overview(name, 1000));
    }
    if (path === "/api/workspace/billing/assistant") return json({ checklist: { done: 4, total: 4, steps: [] } });
    if (path === "/api/workspace/billing/invoices") {
      return json({
        invoices: [
          { id: "inv-1", status: "paid", paidAt: "2027-01-01", issuedAt: "2027-01-01", createdAt: "2027-01-01", total: 1000, paid: 1000 },
          ...Array.from({ length: 32 }, (_, i) => ({ id: `d${i}`, status: "draft", total: 1000, createdAt: "2027-01-01" })),
        ],
      });
    }
    if (path === "/api/workspace/billing/payments") {
      return json({
        payments: [{
          id: "pay-1",
          invoiceId: "inv-1",
          channel: "card",
          method: {},
          amount: 1030,
          invoiceAmount: 1000,
          cardFee: 30,
          fee: 70,
          net: 960,
          refunded: 0,
          status: "succeeded",
          createdAt: "2027-01-01T18:00:00Z",
        }],
      });
    }
    if (path === "/api/workspace/billing/clients") return json({ clients: [{ id: "c1", name: "Pat" }] });
    if (path === "/api/workspace/billing/payouts") {
      return json({
        balance: {
          available: 960,
          pending: 0,
          gross: 1030,
          fees: 70,
          refunds: 0,
          paidOut: 0,
          breakdown: { invoiceAmount: 1000, cardFeePaid: 30, processingFee: 40, stayblzFee: 30, combinedFee: null, barnKeeps: 960, refunded: 0, disputed: 0, remaining: 960, splitKnown: true },
        },
        payments: [{
          id: "pay-1",
          amount: 1030,
          fee: 70,
          net: 960,
          invoiceAmount: 1000,
          cardFee: 30,
          status: "succeeded",
          createdAt: "2027-01-01T18:00:00Z",
          breakdown: { invoiceAmount: 1000, cardFeePaid: 30, processingFee: 40, stayblzFee: 30, combinedFee: null, barnKeeps: 960, refunded: 0, disputed: 0, remaining: 960, splitKnown: true },
        }],
        payouts: [],
      });
    }
    if (path === "/api/workspace/billing/horse-pnl") {
      return json({ from: "2026-01-01", to: "2027-01-01", incomeCents: 0, expenseCents: 0, netCents: 0, billedCents: 0, purseCents: 0, horses: [], owners: [], lines: [] });
    }
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
}

test("SB-092/101/103: dashboard and Barn Office use the same net, with the card fee broken out", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Drafts to send")).toBeVisible();
  await expect(page.getByText("Pending Approvals")).toHaveCount(0);
  await expect(page.locator(".bo-card")).toContainText("32");
  await expect(page.getByRole("link", { name: /Net to barn, last 30 days/ })).toContainText("$9.60");
  await expect(page.locator(".bo-card")).toContainText("$9.60");

  await page.goto("/workspace/billing");
  await expect(page.getByRole("heading", { name: "Net to barn" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("$9.60").first()).toBeVisible();
  await expect(page.getByText("Collected (incl. $0.30 card fee)")).toBeVisible();
  await expect(page.getByText("$10.30")).toBeVisible();

  await page.goto("/workspace/billing/payouts");
  await expect(page.locator("h1")).toHaveText("Payouts");
  await page.getByText("Jan 1, 2027 · Online payment").click();
  await expect(page.getByText("You get").first()).toBeVisible();
  await expect(page.getByText("$9.60").first()).toBeVisible();
});

test("SB-102: a billing stable link keeps the sidebar on the same barn as the header", async ({ page }) => {
  await signedIn(page, { stables: [supreme, canales] });
  await page.addInitScript(({ userId, canalesId, stables }) => {
    localStorage.setItem(`stayblz.context.${userId}`, canalesId);
    localStorage.setItem(`stayblz.stable.${userId}`, canalesId);
    localStorage.setItem(`stayblz.stables.${userId}`, JSON.stringify(stables));
  }, { userId: member.id, canalesId: canales.id, stables: [supreme, canales] });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/workspace/billing?stable=${supreme.id}`);
  await expect(page.getByRole("heading", { name: "Barn office" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /Current context, Supreme Q Racing/ })).toBeVisible();
  await expect(page.locator(".bl-kicker")).toHaveText("SUPREME Q RACING · BARN OFFICE");
  await expect(page.getByRole("button", { name: /Current context, Canales Racing Stayblz/ })).toHaveCount(0);
});

test("SB-007: a failed stable load shows retry instead of no barn", async ({ page }) => {
  await signedIn(page, { workspaces: "fail" });
  await page.addInitScript(({ userId }) => {
    localStorage.removeItem(`stayblz.stables.${userId}`);
    sessionStorage.removeItem(`stayblz.stables.${userId}`);
  }, { userId: member.id });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace");
  await expect(page.getByText("Could not load your stable")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Create or join a barn" })).toHaveCount(0);
  await expect(page.getByText("No stable yet")).toHaveCount(0);
});

test("SB-007: a slow stable load shows loading instead of no barn", async ({ page }) => {
  await signedIn(page, { workspaces: "hang", stables: [supreme] });
  await page.addInitScript(({ userId }) => {
    localStorage.removeItem(`stayblz.stables.${userId}`);
    sessionStorage.removeItem(`stayblz.stables.${userId}`);
  }, { userId: member.id });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByText("Loading your stable…")).toBeVisible({ timeout: 5_000 });
  await expect(page.getByRole("link", { name: "Create or join a barn" })).toHaveCount(0);
});

test("SB-088: Horse profit keeps Ask Anna in the header, not a lone bar", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/pnl");
  await expect(page.getByRole("heading", { name: "Horse profit" })).toBeVisible({ timeout: 15_000 });
  const anna = page.getByRole("button", { name: "Ask Anna", exact: true });
  await expect(anna).toBeVisible();
  await expect(page.locator(".anna-help")).toHaveCount(0);
  await expect(page.locator(".bl-head-actions").getByRole("button", { name: "Ask Anna" })).toBeVisible();
  const box = await anna.boundingBox();
  expect(box).toBeTruthy();
  expect(box!.width).toBeLessThan(220);
});
