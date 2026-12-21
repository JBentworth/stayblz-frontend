import { expect, test, type Page } from "@playwright/test";

const JASON = "11111111-1111-4111-8111-111111111111";
const CANALES = "22222222-2222-4222-8222-222222222222";
const RENTAL = "33333333-3333-4333-8333-333333333333";
const OTHER = "44444444-4444-4444-8444-444444444444";

const jason = {
  id: JASON,
  username: "jason",
  displayName: "Jason Berry",
  role: "member",
  email: "jason@example.test",
  emailVerified: true,
  profile: { firstName: "Jason", lastName: "Berry" },
  preferences: { updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const canales = {
  ...jason,
  id: CANALES,
  username: "canales",
  displayName: "Canales Racing Stables",
  email: "canales@example.test",
  profile: { firstName: "Canales", lastName: "Racing" },
};

function rental(overrides: Record<string, unknown> = {}) {
  return {
    id: RENTAL,
    landlord: { id: JASON, name: "Jason Berry" },
    renter: { id: CANALES, name: "Canales Racing Stables" },
    stallCount: 4,
    monthlyPricePerStallCents: 17500,
    monthlyChargeCents: 70000,
    barnName: "Canales Racing Stables",
    note: "",
    status: "active",
    balanceCents: 40000,
    charges: [
      { id: "c1", period: "2026-12", amountCents: 70000, stallCount: 4, monthlyPricePerStallCents: 17500, createdAt: "2026-12-01T12:00:00.000Z" },
    ],
    payments: [
      { id: "p1", amountCents: 30000, paidOn: "2026-12-05", method: "check", note: "Partial December", recordedBy: { id: JASON, name: "Jason Berry" }, recordedAt: "2026-12-05T18:00:00.000Z" },
    ],
    ...overrides,
  };
}

async function mockApp(page: Page, opts: { user?: typeof jason; flag?: boolean; missingApi?: boolean } = {}) {
  const user = opts.user ?? jason;
  const flag = opts.flag ?? true;
  let current = rental();
  await page.unroute("**/api/**").catch(() => undefined);
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/notifications/settings") return route.fulfill({ json: { settings: { enabled: true, devices: 0 }, push: { available: false, publicKey: null } } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path === "/api/features") return route.fulfill({ json: flag ? { stallRentals: true } : {} });
    if (path === "/api/community/search") {
      return route.fulfill({ json: { people: [{ id: CANALES, name: "Canales Racing Stables", headline: "", horses: 0, me: false }], horses: [] } });
    }
    if (opts.missingApi && path.startsWith("/api/stall-rentals")) {
      return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
    }
    if (path === "/api/stall-rentals" && req.method() === "GET") {
      const asLandlord = user.id === JASON ? [current] : [];
      const asRenter = user.id === CANALES ? [current] : [];
      if (user.id === JASON) {
        asLandlord.push(rental({
          id: OTHER,
          renter: { id: "55555555-5555-4555-8555-555555555555", name: "North Barn" },
          barnName: "North Barn",
          stallCount: 2,
          monthlyPricePerStallCents: 15000,
          monthlyChargeCents: 30000,
          balanceCents: 30000,
          payments: [],
        }));
      }
      return route.fulfill({ json: { asLandlord, asRenter } });
    }
    if (path === `/api/stall-rentals/${RENTAL}/payments` && req.method() === "POST") {
      const body = req.postDataJSON() as { amountCents: number; paidOn: string; method: string; note: string };
      current = rental({
        balanceCents: current.balanceCents - body.amountCents,
        payments: [
          { id: "p2", amountCents: body.amountCents, paidOn: body.paidOn, method: body.method, note: body.note, recordedBy: { id: user.id, name: user.displayName }, recordedAt: "2026-12-21T12:00:00.000Z" },
          ...current.payments,
        ],
      });
      return route.fulfill({ json: { rental: current } });
    }
    if (path === `/api/stall-rentals/${RENTAL}` && req.method() === "PATCH") {
      const body = req.postDataJSON() as { stallCount: number; monthlyPricePerStallCents: number; barnName: string; note: string };
      current = rental({
        ...body,
        monthlyChargeCents: body.stallCount * body.monthlyPricePerStallCents,
        charges: [{ id: "c1", period: "2026-12", amountCents: body.stallCount * body.monthlyPricePerStallCents, stallCount: body.stallCount, monthlyPricePerStallCents: body.monthlyPricePerStallCents, createdAt: "2026-12-01T12:00:00.000Z" }],
        balanceCents: body.stallCount * body.monthlyPricePerStallCents - 30000,
      });
      return route.fulfill({ json: { rental: current } });
    }
    return route.fulfill({ json: {} });
  });
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("stall rentals stay hidden unless the server flag is on", async ({ page }) => {
  await mockApp(page, { flag: false });
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Stall rentals" })).toHaveCount(0);
  await page.goto("/stall-rentals");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
});

test("landlord and renter see the same ledger and can record a payment", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockApp(page, { user: jason });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Stall rentals" }).first()).toBeVisible();
  await page.getByRole("link", { name: "Stall rentals" }).first().click();
  await expect(page.getByRole("heading", { name: "Stall rentals" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "As landlord" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Canales Racing Stables" }).first()).toBeVisible();
  await expect(page.getByText("$175.00 / stall").first()).toBeVisible();
  await expect(page.getByText("$150.00 / stall")).toBeVisible();
  await expect(page.getByText("Owes you $400.00").first()).toBeVisible();
  await page.getByRole("button", { name: /Canales Racing Stables/ }).click();
  await expect(page.getByRole("heading", { name: "Monthly charges" })).toBeVisible();
  await expect(page.getByText("Partial December")).toBeVisible();
  await page.getByLabel("Monthly price per stall").fill("180.00");
  await page.getByRole("button", { name: "Save rental" }).click();
  await expect(page.getByText("$180.00 / stall").first()).toBeVisible();
  await page.getByRole("button", { name: "Record a payment" }).click();
  await expect(page.getByRole("heading", { name: "Record a payment" })).toBeVisible();
  await page.getByLabel("Amount").fill("400.00");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText("Payment recorded. Both sides see this ledger.")).toBeVisible();
  await expect(page.getByText("$400.00").first()).toBeVisible();

  await mockApp(page, { user: canales });
  await page.goto("/stall-rentals?view=renter");
  await expect(page.getByRole("tab", { name: "As renter" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Landlord: Jason Berry").first()).toBeVisible();
  await expect(page.getByText("You owe $400.00").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a rental" })).toHaveCount(0);
  await page.getByRole("button", { name: "Record a payment" }).click();
  await expect(page.getByText("Stayblz does not collect a card payment.")).toBeVisible();
});

test("missing stall rental routes use the local preview ledger", async ({ page }) => {
  await mockApp(page, { missingApi: true });
  await page.goto("/stall-rentals");
  await expect(page.getByText("Preview ledger on this device")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No stall rentals yet" })).toBeVisible();
  await page.getByRole("button", { name: "Add a rental" }).click();
  await page.getByPlaceholder("Member name").fill("Canales");
  await page.getByRole("button", { name: "Canales Racing Stables" }).click();
  await page.getByLabel("Stalls").fill("3");
  await page.getByLabel("Monthly price per stall").fill("165");
  await page.getByRole("button", { name: "Add rental" }).click();
  await expect(page.getByText("3 stalls").first()).toBeVisible();
  await expect(page.getByText("$165.00 / stall").first()).toBeVisible();
});

test("stall rental screens fit phone and desktop", async ({ page }) => {
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : width === 768 ? 1024 : 900 });
    await mockApp(page, { user: jason });
    await page.goto("/stall-rentals?view=landlord&rental=" + RENTAL);
    await expect(page.getByRole("heading", { name: "Stall rentals", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Record a payment" })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await mockApp(page, { user: canales });
    await page.goto("/stall-rentals?view=renter&rental=" + RENTAL);
    await expect(page.getByText("You owe each month")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(1);
  }
});
