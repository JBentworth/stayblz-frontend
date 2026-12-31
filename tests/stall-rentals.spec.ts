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
    priceCentsPerStall: 15000,
    monthlyAmountCents: 60000,
    renterName: "Canales Racing Stables",
    landlordUserId: JASON,
    landlordName: "Jason Berry",
    renterUserId: CANALES,
    notes: "",
    totals: { chargedCents: 60000, paidCents: 30000, returnedCents: 0, balanceCents: 30000 },
    charges: [
      { id: "c1", periodStart: "2026-12-01", periodEnd: "2026-12-31", amountCents: 60000, stallCount: 4, priceCentsPerStall: 15000 },
    ],
    payments: [
      { id: "p1", amountCents: 30000, paidOn: "2026-12-05", method: "check", direction: "renter_to_landlord", note: "Partial December", recordedBy: JASON },
    ],
    ...overrides,
  };
}

async function mockApp(page: Page, opts: { user?: typeof jason; flag?: boolean; missingApi?: boolean; pendingApi?: boolean } = {}) {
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
    if (opts.pendingApi && path.startsWith("/api/stall-rentals")) {
      return route.fulfill({ status: 503, json: { error: "Stall rentals are not on this database yet.", code: "schema_pending" } });
    }
    const detail = (row: ReturnType<typeof rental>) => ({ rental: row, charges: row.charges, payments: row.payments, totals: row.totals });
    if (path === "/api/stall-rentals" && req.method() === "GET") {
      const asLandlord = user.id === JASON ? [current] : [];
      const asRenter = user.id === CANALES ? [current] : [];
      if (user.id === JASON) {
        asLandlord.push(rental({
          id: OTHER,
          renter: { id: "55555555-5555-4555-8555-555555555555", name: "North Barn" },
          renterUserId: "55555555-5555-4555-8555-555555555555",
          renterName: "North Barn",
          stallCount: 2,
          priceCentsPerStall: 17500,
          monthlyAmountCents: 35000,
          totals: { chargedCents: 35000, paidCents: 0, returnedCents: 0, balanceCents: 35000 },
          charges: [{ id: "c2", periodStart: "2026-12-01", periodEnd: "2026-12-31", amountCents: 35000, stallCount: 2, priceCentsPerStall: 17500 }],
          payments: [],
        }));
      }
      return route.fulfill({ json: { rentals: [...asLandlord, ...asRenter], asLandlord, asRenter } });
    }
    if (path === `/api/stall-rentals/${RENTAL}` && req.method() === "GET") return route.fulfill({ json: detail(current) });
    if (path === `/api/stall-rentals/${OTHER}` && req.method() === "GET") {
      return route.fulfill({ json: detail(rental({
        id: OTHER,
        renter: { id: "55555555-5555-4555-8555-555555555555", name: "North Barn" },
        renterUserId: "55555555-5555-4555-8555-555555555555",
        renterName: "North Barn",
        stallCount: 2,
        priceCentsPerStall: 17500,
        monthlyAmountCents: 35000,
        totals: { chargedCents: 35000, paidCents: 0, returnedCents: 0, balanceCents: 35000 },
        charges: [{ id: "c2", periodStart: "2026-12-01", periodEnd: "2026-12-31", amountCents: 35000, stallCount: 2, priceCentsPerStall: 17500 }],
        payments: [],
      })) });
    }
    if (path === `/api/stall-rentals/${RENTAL}/payments` && req.method() === "POST") {
      const body = req.postDataJSON() as { amountCents: number; paidOn: string; method: string; note: string };
      const paid = (current.totals?.paidCents ?? 30000) + body.amountCents;
      current = rental({
        totals: { chargedCents: 60000, paidCents: paid, returnedCents: 0, balanceCents: 60000 - paid },
        payments: [
          { id: "p2", amountCents: body.amountCents, paidOn: body.paidOn, method: body.method, direction: "renter_to_landlord", note: body.note, recordedBy: user.id },
          ...current.payments,
        ],
      });
      return route.fulfill({ status: 201, json: detail(current) });
    }
    if (path === `/api/stall-rentals/${RENTAL}` && req.method() === "PATCH") {
      const body = req.postDataJSON() as { stallCount: number; priceCentsPerStall: number; renterName: string; notes: string };
      const monthly = body.stallCount * body.priceCentsPerStall;
      current = rental({
        stallCount: body.stallCount,
        priceCentsPerStall: body.priceCentsPerStall,
        monthlyAmountCents: monthly,
        renterName: body.renterName,
        notes: body.notes,
        charges: [{ id: "c1", periodStart: "2026-12-01", periodEnd: "2026-12-31", amountCents: monthly, stallCount: body.stallCount, priceCentsPerStall: body.priceCentsPerStall }],
        totals: { chargedCents: monthly, paidCents: 30000, returnedCents: 0, balanceCents: monthly - 30000 },
      });
      return route.fulfill({ json: detail(current) });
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

test("stall rentals ignore a client-only flag name", async ({ page }) => {
  await mockApp(page, { flag: false });
  await page.route("**/api/features", async (route) => {
    await route.fulfill({ json: { FEATURE_STALL_RENTALS: true, stallRentals: false } });
  });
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
  await expect(page.getByRole("heading", { name: "Canales Racing Stables" })).toHaveCount(1);
  await expect(page.getByText("$150.00 / stall").first()).toBeVisible();
  await expect(page.getByText("$175.00 / stall")).toBeVisible();
  await expect(page.getByText("Owes you $300.00").first()).toBeVisible();
  await page.getByRole("button", { name: /Canales Racing Stables/ }).first().click();
  await expect(page.getByRole("heading", { name: "Monthly charges" })).toBeVisible();
  await expect(page.getByText("Partial December")).toBeVisible();
  await expect(page.getByText("Dec 5, 2026")).toBeVisible();
  await expect(page.getByLabel("Monthly price per stall")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit rental" }).click();
  await page.getByLabel("Monthly price per stall").fill("180.00");
  await page.getByRole("button", { name: "Save rental" }).click();
  await expect(page.getByText("$180.00 / stall").first()).toBeVisible();
  await page.getByRole("button", { name: "Record a payment" }).click();
  await expect(page.getByRole("heading", { name: "Record a payment" })).toBeVisible();
  await page.getByLabel("Amount").fill("400.00");
  await page.getByLabel("Date paid").fill("2026-12-20");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText("Payment recorded. Both sides see this ledger.")).toBeVisible();
  await expect(page.getByText("$400.00").first()).toBeVisible();
  await expect(page.getByText("Dec 20, 2026")).toBeVisible();
  await expect(page.getByText("2026-12-20")).toHaveCount(0);

  await mockApp(page, { user: canales });
  await page.goto("/stall-rentals?view=renter");
  await expect(page.getByRole("tab", { name: "As renter" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Landlord: Jason Berry" })).toHaveCount(1);
  await expect(page.getByText("Stalls rented from Jason Berry")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Ledger" })).toBeVisible();
  await expect(page.getByText("You owe $300.00").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Canales Racing Stables" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add a rental" })).toHaveCount(0);
  await page.getByRole("button", { name: "Record a payment" }).click();
  await expect(page.getByText("Stayblz does not collect a card payment.")).toBeVisible();
});

test("a missing stall rental route shows an error and no preview copy", async ({ page }) => {
  await mockApp(page, { missingApi: true });
  await page.goto("/stall-rentals");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Stall rentals aren't available yet.")).toBeVisible();
  await expect(page.getByText(/preview|local contract|docs\/stall-rentals|Route not found/i)).toHaveCount(0);
});

test("an unapplied stall rental migration says rentals aren't ready yet", async ({ page }) => {
  await mockApp(page, { pendingApi: true });
  await page.goto("/stall-rentals");
  await expect(page.getByText("Stall rentals aren't ready yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("stall rental links show only when the flag is on", async ({ page }) => {
  await mockApp(page, { flag: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Stall rentals" }).first()).toBeVisible();
  await page.goto("/account/horses");
  await expect(page.locator(".cm-related").getByRole("link", { name: "Stall rentals" })).toBeVisible();
  await page.goto("/account");
  await expect(page.locator(".acct-related").getByRole("link", { name: "Stall rentals" })).toBeVisible();
  await mockApp(page, { flag: false });
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Stall rentals" })).toHaveCount(0);
  await page.goto("/account/horses");
  await expect(page.getByRole("link", { name: "Stall rentals" })).toHaveCount(0);
  await page.goto("/account");
  await expect(page.getByRole("link", { name: "Stall rentals" })).toHaveCount(0);
});

async function headerClear(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector(".gx-header");
    const edge = header ? header.getBoundingClientRect().bottom : 0;
    const nodes = [...document.querySelectorAll<HTMLElement>(".sr-page h1, .sr-page h2, .sr-page h3, .sr-page p, .sr-page button, .sr-page .sr-chip, .sr-page .sr-rental, .sr-page .sr-card, .sr-page .sr-detail, .sr-page .sr-line")];
    return nodes.flatMap((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.height < 2 || rect.bottom <= edge || rect.top >= edge + 12) return [];
      if (rect.top >= edge - 0.5) return [];
      return [`${(el.textContent || el.className).trim().slice(0, 40)} top=${Math.round(rect.top)} bottom=${Math.round(rect.bottom)} edge=${Math.round(edge)}`];
    });
  });
}

test("scrolled stall rental cards stay clear of the sticky header", async ({ page }) => {
  for (const width of [390, 768, 1280, 1440]) {
    const height = width <= 390 ? 844 : width === 768 ? 1024 : 900;
    await page.setViewportSize({ width, height });
    await mockApp(page, { user: jason });
    await page.goto("/stall-rentals?view=landlord&rental=" + RENTAL);
    await expect(page.getByRole("heading", { name: "Ledger" })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(250);
    expect(await headerClear(page), `landlord ${width}`).toEqual([]);
    await mockApp(page, { user: canales });
    await page.goto("/stall-rentals?view=renter&rental=" + RENTAL);
    await expect(page.getByRole("heading", { name: "Landlord: Jason Berry" })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(250);
    expect(await headerClear(page), `renter ${width}`).toEqual([]);
  }
});

async function cardWidths(page: Page) {
  return page.evaluate(() => {
    const footer = document.querySelector(".gx-footer")!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>(".sr-card, .sr-empty, .sr-rental, .sr-detail")].map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        name: el.className,
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        footerLeft: Math.round(footer.left),
        footerRight: Math.round(footer.right),
      };
    }).filter((row) => Math.abs(row.left - row.footerLeft) > 1 || Math.abs(row.right - row.footerRight) > 1);
  });
}

test("stall rental cards span the same width as the footer", async ({ page }) => {
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : width === 768 ? 1024 : 900 });
    await mockApp(page, { user: jason });
    await page.goto("/stall-rentals?view=landlord&rental=" + RENTAL);
    await expect(page.getByRole("heading", { name: "Ledger" })).toBeVisible();
    expect(await cardWidths(page), `landlord ${width}`).toEqual([]);
    await mockApp(page, { user: canales });
    await page.goto("/stall-rentals?view=renter&rental=" + RENTAL);
    await expect(page.getByRole("heading", { name: "Landlord: Jason Berry" })).toBeVisible();
    expect(await cardWidths(page), `renter ${width}`).toEqual([]);
  }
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
    await expect(page.getByRole("heading", { name: "Landlord: Jason Berry" })).toBeVisible();
    await expect(page.getByText("You owe each month")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(1);
  }
});
