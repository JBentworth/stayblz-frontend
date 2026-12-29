import { expect, test, type Page, type Route } from "@playwright/test";

// SB-124: invoices at 360–tablet keep number, client, due, amounts, and status on screen.
// SB-126: client row actions stay clear of the floating assistant, including the last row.

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const invoices = [
  {
    id: "i-paid",
    number: "SQR-0005",
    issuer: "stable",
    kind: "stable",
    status: "paid",
    stableId: stable,
    billTo: { name: "Jason Berry" },
    total: 1000,
    paid: 1000,
    refunded: 0,
    due: 0,
    dueOn: "2026-12-26",
    issuedAt: "2026-12-26T12:00:00Z",
    createdAt: "2026-12-26T12:00:00Z",
    inFlight: false,
  },
  {
    id: "i-open",
    number: "SQR-0004",
    issuer: "stable",
    kind: "stable",
    status: "open",
    stableId: stable,
    billTo: { name: "Saul Mendoza" },
    total: 68000,
    paid: 0,
    refunded: 0,
    due: 68000,
    dueOn: "2026-05-04",
    issuedAt: "2026-12-26T12:00:00Z",
    createdAt: "2026-12-26T12:00:00Z",
    inFlight: false,
  },
  {
    id: "i-draft",
    number: null,
    issuer: "stable",
    kind: "stable",
    status: "draft",
    stableId: stable,
    billTo: { name: "Golden Cornel Stables" },
    total: 77500,
    paid: 0,
    refunded: 0,
    due: 77500,
    dueOn: null,
    issuedAt: null,
    createdAt: "2026-12-09T12:00:00Z",
    inFlight: false,
  },
];

const clients = [
  { id: "c1", name: "Abel Gonzalez", email: "", phone: "(801) 518-6168", company: "", notes: "", archived: false, owed: 0 },
  { id: "c2", name: "Angi Kellett", email: "wesandangikellett@gmail.com", phone: "(801) 391-8345", company: "", notes: "", archived: false, owed: 0 },
  { id: "c3", name: "Jason Berry", email: "jason@example.test", phone: "", company: "", notes: "", archived: false, owed: 0 },
];

const overview = {
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: stable, status: "active", charges_enabled: true, legal_name: "Supreme Q Racing", business_type: "company", email: "", phone: "", statement_name: "SQR", payout: {}, invoice_prefix: "SQR", next_number: 6, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: false },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 1, open: 1, openTotal: 68000, overdue: 1, overdueTotal: 68000, paid30: 1000 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 3,
  recentPayments: [],
};

async function signedIn(page: Page, invoiceRows: Record<string, unknown>[] = invoices) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] } });
    if (path === "/api/features") return route.fulfill({ json: { barnAssistant: true, aiCollections: true } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview });
    if (path === "/api/workspace/billing/invoices") return route.fulfill({ json: { invoices: invoiceRows } });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients } });
    if (path === "/api/workspace/billing/horses") {
      return route.fulfill({ json: { horses: [{ id: "h1", name: "Sample Horse", owners: [], billedBps: 0 }] } });
    }
    if (path === "/api/workspace/billing/payments") return route.fulfill({ json: { payments: [] } });
    if (path.includes("/reminders")) return route.fulfill({ json: { items: [] } });
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function fullyOnScreen(page: Page, locator: ReturnType<Page["locator"]>, name: string) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  expect(box, name).toBeTruthy();
  const view = page.viewportSize();
  expect(view, name).toBeTruthy();
  expect(box!.x, `${name} left`).toBeGreaterThanOrEqual(-0.5);
  expect(box!.x + box!.width, `${name} right`).toBeLessThanOrEqual(view!.width + 0.5);
  expect(box!.width, `${name} width`).toBeGreaterThan(8);
  expect(box!.height, `${name} height`).toBeGreaterThan(8);
}

function overlaps(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

test("Invoices tab keeps one New invoice and shows every invoice field from 360px to tablet", async ({ page }) => {
  await signedIn(page);
  for (const width of [360, 390, 500, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/workspace/billing/invoices");
    await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "New invoice" })).toHaveCount(1);
    await expect(page.locator(".bl-head-actions").getByRole("link", { name: "New invoice" })).toHaveCount(0);
    expect(await overflow(page), `page overflow at ${width}`).toBeLessThanOrEqual(0);

    const wrap = page.locator(".bl-invoices-wrap");
    await wrap.scrollIntoViewIfNeeded();
    expect(await wrap.evaluate((el) => el.scrollWidth - el.clientWidth), `table wrap overflow at ${width}`).toBeLessThanOrEqual(1);

    const paid = page.locator(".bl-invoices tbody tr").filter({ hasText: "SQR-0005" });
    await fullyOnScreen(page, paid.getByRole("link", { name: "SQR-0005" }), `SQR-0005 at ${width}`);
    await expect(paid.getByRole("link", { name: "SQR-0005" })).toHaveCSS("white-space", "nowrap");
    await fullyOnScreen(page, paid.getByText("Jason Berry"), `Jason Berry at ${width}`);
    await expect(paid.locator("[data-label='Due']")).toBeHidden();
    await fullyOnScreen(page, paid.getByText("$10.00"), `paid total at ${width}`);
    await expect(paid.locator("[data-label='Balance']")).toBeHidden();
    await fullyOnScreen(page, paid.locator(".bl-pill"), `paid status at ${width}`);
    await expect(paid.locator(".bl-pill")).toHaveText("Paid");

    const open = page.locator(".bl-invoices tbody tr").filter({ hasText: "SQR-0004" });
    await fullyOnScreen(page, open.getByRole("link", { name: "SQR-0004" }), `SQR-0004 at ${width}`);
    await fullyOnScreen(page, open.getByText("Saul Mendoza"), `Saul Mendoza at ${width}`);
    await fullyOnScreen(page, open.getByText("May 4, 2026"), `open due at ${width}`);
    await expect(open.locator("[data-label='Due']")).toContainText("May 4, 2026");
    expect(await open.locator("[data-label='Due']").evaluate((el) => getComputedStyle(el, "::before").content), `due label at ${width}`).toMatch(/Due/);
    await fullyOnScreen(page, open.getByText("$680.00").first(), `open total at ${width}`);
    await fullyOnScreen(page, open.locator("[data-label='Balance']"), `open balance at ${width}`);
    const clientBox = await open.locator("[data-label='Client']").boundingBox();
    const dueBox = await open.locator("[data-label='Due']").boundingBox();
    const totalBox = await open.locator("[data-label='Total']").boundingBox();
    const balanceBox = await open.locator("[data-label='Balance']").boundingBox();
    expect(clientBox && dueBox && totalBox && balanceBox, `open field boxes at ${width}`).toBeTruthy();
    expect(Math.abs(clientBox!.y - dueBox!.y), `client and due share a line at ${width}`).toBeLessThan(4);
    expect(overlaps(totalBox!, balanceBox!), `total and balance overlap at ${width}`).toBe(false);
    await fullyOnScreen(page, open.locator(".bl-pill"), `open status at ${width}`);
    const openTint = await open.evaluate((row) => {
      const rowBg = getComputedStyle(row).backgroundColor;
      const cellBgs = [...row.querySelectorAll("td")].map((cell) => getComputedStyle(cell).backgroundColor);
      return { rowBg, cellBgs };
    });
    expect(openTint.rowBg, `overdue block tint at ${width}`).not.toBe("rgba(0, 0, 0, 0)");
    expect(openTint.cellBgs.every((bg) => bg === "rgba(0, 0, 0, 0)" || bg === "transparent"), `overdue cell stripes at ${width}`).toBe(true);

    const draft = page.locator(".bl-invoices tbody tr").filter({ hasText: "Golden Cornel Stables" });
    await fullyOnScreen(page, draft.getByRole("link", { name: /Draft/ }), `Draft at ${width}`);
    await fullyOnScreen(page, draft.getByText("Golden Cornel Stables").first(), `draft client at ${width}`);
    await expect(draft.locator("[data-label='Due']")).toContainText("Not sent");
    await fullyOnScreen(page, draft.getByText("$775.00").first(), `draft total at ${width}`);
    await expect(draft.locator("[data-label='Balance']")).toContainText("$775.00");
    await fullyOnScreen(page, draft.locator(".bl-pill"), `draft status at ${width}`);

    const orb = page.locator(".ai-orb.ai-ask");
    await expect(orb).toBeVisible();
    const orbBox = await orb.boundingBox();
    expect(orbBox, `orb at ${width}`).toBeTruthy();
    for (const row of [paid, open, draft]) {
      for (const target of [row.locator(".bl-pill"), row.locator("[data-label='Client']"), row.getByRole("link").first()]) {
        await target.scrollIntoViewIfNeeded();
        const box = await target.boundingBox();
        expect(box, `invoice field at ${width}`).toBeTruthy();
        expect(overlaps(box!, orbBox!), `invoice field overlaps orb at ${width}`).toBe(false);
      }
    }
  }
});

test("Large invoice amounts never overlap total and balance at 360 and 390", async ({ page }) => {
  await signedIn(page, [
    {
      id: "i-12500",
      number: "SQR-0100",
      issuer: "stable",
      kind: "stable",
      status: "open",
      stableId: stable,
      billTo: { name: "Saul Mendoza" },
      total: 1250000,
      paid: 0,
      refunded: 0,
      due: 1250000,
      dueOn: "2026-06-01",
      issuedAt: "2026-12-26T12:00:00Z",
      createdAt: "2026-12-26T12:00:00Z",
      inFlight: false,
    },
    {
      id: "i-125000",
      number: "SQR-0101",
      issuer: "stable",
      kind: "stable",
      status: "open",
      stableId: stable,
      billTo: { name: "Golden Cornel Stables" },
      total: 12500000,
      paid: 0,
      refunded: 0,
      due: 12500000,
      dueOn: "2026-06-01",
      issuedAt: "2026-12-26T12:00:00Z",
      createdAt: "2026-12-26T12:00:00Z",
      inFlight: false,
    },
  ]);
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/workspace/billing/invoices");
    await expect(page.getByRole("link", { name: "SQR-0100" })).toBeVisible();
    for (const [number, amount] of [["SQR-0100", "$12,500.00"], ["SQR-0101", "$125,000.00"]] as const) {
      const row = page.locator(".bl-invoices tbody tr").filter({ hasText: number });
      const total = row.locator("[data-label='Total']");
      const balance = row.locator("[data-label='Balance']");
      await fullyOnScreen(page, total, `${number} total at ${width}`);
      await fullyOnScreen(page, balance, `${number} balance at ${width}`);
      await expect(total).toContainText(amount);
      await expect(balance).toContainText(amount);
      const totalBox = await total.boundingBox();
      const balanceBox = await balance.boundingBox();
      expect(totalBox && balanceBox, `${number} amount boxes at ${width}`).toBeTruthy();
      expect(overlaps(totalBox!, balanceBox!), `${number} total overlaps balance at ${width}`).toBe(false);
    }
    expect(await overflow(page), `large amount overflow at ${width}`).toBeLessThanOrEqual(0);
  }
});

test("Invoices desktop keeps the six-column table and the header New invoice on other Barn office pages", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/billing/invoices");
  await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
  await expect(page.locator(".bl-invoices thead")).toBeVisible();
  await expect(page.locator(".bl-invoices thead th")).toHaveText(["Invoice", "Client", "Due", "Total", "Balance", "Status"]);
  await expect(page.locator(".bl-invoices tbody tr").first()).toHaveCSS("display", "table-row");
  await expect(page.locator(".bl-invoices tbody tr").filter({ hasText: "SQR-0005" }).locator("[data-label='Due']")).toBeVisible();
  await expect(page.locator(".bl-invoices tbody tr.is-flag td").first()).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(page.getByRole("link", { name: "New invoice" })).toHaveCount(1);

  await page.goto("/workspace/billing/clients");
  await expect(page.locator(".bl-head-actions").getByRole("link", { name: "New invoice" })).toBeVisible();
});

test("Clients row actions stay clear of the assistant orb, including the last row", async ({ page }) => {
  await signedIn(page);
  for (const width of [360, 390, 500, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/workspace/billing/clients");
    await expect(page.getByRole("heading", { name: "Clients", level: 1 })).toBeVisible();
    const orb = page.locator(".ai-orb.ai-ask");
    await expect(orb).toBeVisible();
    const orbBox = await orb.boundingBox();
    expect(orbBox, `orb at ${width}`).toBeTruthy();

    const invites = page.getByRole("button", { name: "Invite to Stayblz" });
    await expect(invites).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const button = invites.nth(i);
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      expect(box, `invite ${i} at ${width}`).toBeTruthy();
      expect(overlaps(box!, orbBox!), `invite ${i} overlaps orb at ${width}`).toBe(false);
      expect(box!.x + box!.width, `invite ${i} right edge at ${width}`).toBeLessThanOrEqual(orbBox!.x + 0.5);
    }

    const last = invites.last();
    await last.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const lastBox = await last.boundingBox();
    const orbAfter = await orb.boundingBox();
    expect(lastBox && orbAfter, `last invite at ${width}`).toBeTruthy();
    expect(overlaps(lastBox!, orbAfter!), `last invite overlaps orb at ${width}`).toBe(false);
    expect(await overflow(page), `clients overflow at ${width}`).toBeLessThanOrEqual(0);

    const owners = page.getByRole("button", { name: "Owners", exact: true });
    await owners.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const ownersBox = await owners.boundingBox();
    const orbForOwners = await orb.boundingBox();
    expect(ownersBox && orbForOwners, `owners at ${width}`).toBeTruthy();
    expect(overlaps(ownersBox!, orbForOwners!), `owners overlaps orb at ${width}`).toBe(false);
  }
});
