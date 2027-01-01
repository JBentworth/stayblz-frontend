import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  username: "owner",
  displayName: "Example Owner",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Example", lastName: "Owner", country: "US", racingRole: "owner" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

const qhRace = {
  id: "qh-nm",
  name: "New Mexico Quarter Horse Derby",
  year: 2027,
  breed: "quarter_horse",
  state: "NM",
  track: { id: "sun", name: "Sunland Park", slug: "sunland-park", state: "NM" },
  payable: true,
  deadlines: [{ id: "d1", label: "Payment", dueOn: "2027-03-01", amountCents: 25000 }],
};
const tbRace = {
  id: "tb-nm",
  name: "New Mexico Thoroughbred Derby",
  year: 2027,
  breed: "thoroughbred",
  state: "NM",
  track: { id: "sun", name: "Sunland Park", slug: "sunland-park", state: "NM" },
  payable: true,
  deadlines: [{ id: "d2", label: "Payment", dueOn: "2027-03-01", amountCents: 25000 }],
};

async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.sessionHint", "in");
  });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, barnAssistant: true, bankLink: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: "stable-1", name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/community/me") return json({ person: { id: member.id, name: "Example Owner" }, settings: {} });
    if (path === `/api/community/people/${member.id}/horses`) {
      return json({ horses: [{ id: "h1", name: "Chiringo", breed: "Thoroughbred" }], restricted: false });
    }
    if (path === "/api/nominations/filters") {
      return json({
        states: [{ state: "NM", name: "New Mexico", count: 0 }],
        tracks: [{ id: "sun", slug: "sunland-park", name: "Sunland Park", state: "NM", count: 1 }],
        unmapped: [],
        unsetBreed: 0,
      });
    }
    if (path === "/api/nominations/races") {
      const breed = url.searchParams.get("breed");
      const races = breed === "thoroughbred" ? [tbRace] : [qhRace];
      return json({ races, total: races.length });
    }
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Bishop Racing",
        settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
        merchant: null,
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 1,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/horse-pnl") {
      return json({ from: "2026-01-01", to: "2026-12-31", incomeCents: 3600, expenseCents: 0, netCents: 3600, horses: [], owners: [] });
    }
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    return json({});
  });
}

for (const width of [390, 1440]) {
  test(`nominations Filters stays in the main content at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await signedIn(page);
    await page.goto("/nominations?tab=shop&breed=quarter_horse&fits=1");
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await expect(sheet).toBeVisible();
    const sheetBox = await sheet.boundingBox();
    expect(sheetBox).toBeTruthy();
    if (width >= 901) {
      const sidebar = page.locator(".gx-sidebar");
      await expect(sidebar).toBeVisible();
      const sideBox = await sidebar.boundingBox();
      expect(sideBox).toBeTruthy();
      expect(sheetBox!.x, "filter panel starts to the right of the sidebar").toBeGreaterThanOrEqual(sideBox!.x + sideBox!.width - 1);
      const overlap = Math.min(sheetBox!.x + sheetBox!.width, sideBox!.x + sideBox!.width) - Math.max(sheetBox!.x, sideBox!.x);
      expect(overlap, "filter panel does not cover the sidebar").toBeLessThanOrEqual(1);
    } else {
      expect(sheetBox!.x).toBeGreaterThanOrEqual(0);
      expect(sheetBox!.x + sheetBox!.width).toBeLessThanOrEqual(width - 60);
    }
  });

  test(`Horse profit header is specific and Ask Anna stays compact at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await signedIn(page);
    await page.goto("/workspace/billing/pnl");
    await expect(page.getByRole("heading", { name: "Horse profit" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Profit and loss for each horse: income, expenses and net.")).toBeVisible();
    await expect(page.locator(".bl-head")).not.toContainText("See who owes you, what's overdue, and what to do next.");
    const anna = page.getByRole("button", { name: "Ask Anna" });
    await expect(anna).toBeVisible();
    const box = await anna.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.width, "Ask Anna is a compact button").toBeLessThan(220);
  });
}

test("Thoroughbred state count matches the listed New Mexico stake", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedIn(page);
  await page.goto("/nominations?tab=shop&breed=thoroughbred");
  await expect(page.getByRole("button", { name: "New Mexico · 1" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "New Mexico Thoroughbred Derby" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New Mexico · 0" })).toHaveCount(0);
});
