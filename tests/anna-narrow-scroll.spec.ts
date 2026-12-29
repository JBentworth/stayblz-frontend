import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const invoices = Array.from({ length: 12 }, (_, index) => ({
  id: `i-${index}`,
  number: `SQR-${String(index + 1).padStart(4, "0")}`,
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: stable,
  billTo: { name: `Client ${index + 1}` },
  total: 10000 + index,
  paid: 0,
  refunded: 0,
  due: 10000 + index,
  dueOn: "2026-12-31",
  issuedAt: "2026-12-26T12:00:00Z",
  createdAt: "2026-12-26T12:00:00Z",
  inFlight: false,
}));

const clients = Array.from({ length: 12 }, (_, index) => ({
  id: `c-${index}`,
  name: `Client ${index + 1}`,
  email: "",
  phone: "",
  company: "",
  notes: "",
  archived: false,
  owed: 0,
}));

async function signedIn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] } });
    if (path === "/api/features") return route.fulfill({ json: { barnAssistant: true } });
    if (path === "/api/workspace/billing/overview") {
      return route.fulfill({
        json: {
          role: "owner",
          stableName: "Supreme Q Racing",
          merchant: { stable_id: stable, status: "active", charges_enabled: true },
          invoices: { drafts: 0, open: 12, openTotal: 120000, overdue: 0, overdueTotal: 0, paid30: 0 },
          charges: { unbilled: 0, unbilledTotal: 0 },
          clients: 12,
          recentPayments: [],
        },
      });
    }
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices } });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients } });
    if (path.includes("/reminders")) return route.fulfill({ json: { items: [] } });
    return route.fulfill({ json: {} });
  });
}

function overlaps(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

async function assertAnnaScrollsAway(page: Page, path: string, row: ReturnType<Page["locator"]>) {
  await page.goto(path);
  const anna = page.getByRole("button", { name: "Ask Anna", exact: true });
  await expect(anna).toBeVisible();
  await expect(row.first()).toBeVisible();
  const position = await page.locator(".anna-help").evaluate((el) => getComputedStyle(el).position);
  expect(position).toBe("static");
  const before = await anna.boundingBox();
  expect(before).toBeTruthy();
  await page.evaluate(() => window.scrollTo(0, 480));
  await expect.poll(async () => (await anna.boundingBox())?.y ?? 0).toBeLessThan((before?.y ?? 0) - 40);
  const annaBox = await anna.boundingBox();
  const rowBox = await row.first().boundingBox();
  if (annaBox && rowBox && annaBox.y + annaBox.height > 0 && annaBox.y < (page.viewportSize()?.height ?? 0)) {
    expect(overlaps(annaBox, rowBox)).toBe(false);
  }
}

test("Ask Anna scrolls away with Barn Office invoices and clients on narrow screens", async ({ page }) => {
  await signedIn(page);
  for (const width of [390, 500]) {
    await page.setViewportSize({ width, height: 844 });
    await assertAnnaScrollsAway(page, "/workspace/billing/invoices", page.locator(".bl-invoices tbody tr"));
    await assertAnnaScrollsAway(page, "/workspace/billing/clients", page.locator(".bl-client-row"));
  }
});

test("Ask Anna stays in the Barn Office page flow on desktop", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/invoices");
  const anna = page.getByRole("button", { name: "Ask Anna", exact: true });
  await expect(anna).toBeVisible();
  expect(await page.locator(".anna-help").evaluate((el) => getComputedStyle(el).position)).toBe("static");
});
