import { expect, test, type Page, type Route } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const clientId = "c1111111-1111-4111-8111-111111111111";
const stripe = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_x", payoutBankInStayblz: false };

const overview = (merchant: Record<string, unknown> | null = null) => ({
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant,
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 2, openTotal: 184000, overdue: 2, overdueTotal: 184000, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 2,
  recentPayments: [],
});

const clients = [
  { id: clientId, name: "Saul Mendoza", email: "mendozasau44@yahoo.com", phone: "(435) 216-2824", company: "", notes: "", archived: false, owed: 184000, overdue: 184000 },
  { id: "c2", name: "Eve Evans", email: "eve@example.test", phone: "", company: "", notes: "", archived: false, owed: 0, overdue: 0 },
];

const horses = [
  { id: "h1", name: "Golden Gate", owners: [], billedBps: 0 },
  { id: "h2", name: "Night Train", owners: [{ clientId, name: "Saul Mendoza", shareBps: 10000 }], billedBps: 10000 },
  { id: "h3", name: "Red Canyon", owners: [], billedBps: 0 },
];

const invoice = (over: Record<string, unknown> = {}) => ({
  id: "i1111111-1111-4111-8111-111111111111",
  number: "SQ-0001",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: stable,
  stableName: "Supreme Q Racing",
  clientId,
  from: { name: "Supreme Q Racing", email: "", phone: "" },
  billTo: { name: "Saul Mendoza" },
  subtotal: 92000,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 92000,
  paid: 0,
  refunded: 0,
  due: 92000,
  allowCard: false,
  allowBank: false,
  memo: "",
  dueOn: "2026-06-01",
  issuedAt: "2026-12-26T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-26T12:00:00Z",
  lines: [{ id: "l1", category: "training", description: "Day rate", quantity: 1, unit: 92000, shareBps: null, taxable: false, amount: 92000, horseId: "h1", horseName: "Golden Gate", serviceOn: "2026-12-01", chargeId: null }],
  payments: [],
  ...over,
});

async function signedIn(page: Page, { delayOverview = 0, sms = false }: { delayOverview?: number; sms?: boolean } = {}) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] } });
    if (path === "/api/features") return route.fulfill({ json: { sms } });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor: stripe } });
    if (path === "/api/workspace/billing/overview") {
      if (delayOverview) await new Promise((resolve) => setTimeout(resolve, delayOverview));
      return route.fulfill({ json: overview(null) });
    }
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients } });
    if (path === `/api/workspace/billing/clients/${clientId}`) {
      return route.fulfill({
        json: {
          client: clients[0],
          horses: [],
          invoices: [invoice(), invoice({ id: "i2", number: "SQ-0002", lines: [{ id: "l2", category: "board", description: "Board", quantity: 1, unit: 92000, shareBps: null, taxable: false, amount: 92000, horseId: "h3", horseName: "Red Canyon", serviceOn: "2026-12-10", chargeId: null }] })],
          charges: [],
          totals: { billed: 184000, paid: 0, owed: 184000, overdue: 184000, lastPaidAt: null },
        },
      });
    }
    if (path === `/api/workspace/billing/clients/${clientId}/sms`) {
      return route.fulfill({ json: { phone: clients[0].phone, optedOut: false, from: "+15550100", priceCentsPerSegment: 5, month: { messages: 0, segments: 0, billedCents: 0 }, messages: [] } });
    }
    if (path === `/api/workspace/billing/clients/${clientId}/sms` && method === "POST") return route.fulfill({ json: { id: "s1", billedCents: 5 } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses } });
    if (path === "/api/workspace/billing/sms/usage") return route.fulfill({ json: { sms: true, from: "+15550100", priceCentsPerSegment: 5, month: { messages: 0, segments: 0, billedCents: 0 } } });
    return route.fulfill({ status: 404, json: { error: "not mocked" } });
  });
}

async function pick(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option }).click();
}

test("new invoice keeps Bill to still while payment setup loads, then shows the usual due date", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signedIn(page, { delayOverview: 800 });
  await page.goto("/workspace/billing/invoices/new");
  const bill = page.getByRole("combobox", { name: "Bill to" });
  await expect(bill).toBeVisible();
  await expect(page.getByText("Checking payment setup…")).toBeVisible();
  await expect(page.getByLabel("Accept cards")).toHaveCount(0);
  const offset = () =>
    bill.evaluate((el) => el.getBoundingClientRect().top - (el.closest(".bl-card")?.getBoundingClientRect().top ?? 0));
  const before = await offset();
  await expect(page.getByText("Clients can't pay online yet")).toBeVisible();
  await expect(page.getByLabel("Accept cards")).not.toBeChecked();
  const after = await offset();
  expect(Math.abs(before - after)).toBeLessThan(2);
  await expect(page.getByText(/Leave blank to use your usual terms: due /)).toBeVisible();
  await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "New invoice", level: 2 })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "All invoices" })).toBeVisible();
  await expect(page.getByText("Bill owners, get paid by card or bank")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More options" })).toBeVisible();
  await expect(page.getByLabel(/Note to the client/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save and send" })).toHaveClass(/btn-primary/);
});

test("new invoice searches clients and horses, notes an open balance, and keeps Type readable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedIn(page);
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("button", { name: "New client" })).toHaveCount(1);
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("combobox", { name: "Bill to" }).fill("saul");
  await page.getByRole("option", { name: /Saul Mendoza/ }).click();
  await expect(page.getByText("Saul Mendoza still owes $1,840.00.")).toBeVisible();
  await page.getByRole("combobox", { name: "Horse", exact: true }).click();
  const options = page.locator(".bl-search-picker-list [role=option]");
  await expect(options.nth(1)).toHaveText("Night Train");
  await expect(page.getByText("This client's horses")).toBeVisible();
  await page.getByRole("option", { name: "Night Train" }).click();
  const type = page.getByLabel("Type");
  await expect(type).toHaveValue("training");
  const box = await type.evaluate((el) => {
    const select = el as HTMLSelectElement;
    const text = select.options[select.selectedIndex]?.text ?? "";
    return { text, width: select.clientWidth, needed: text.length * 8 };
  });
  expect(box.text).toBe("Training / day rate");
  expect(box.width).toBeGreaterThan(150);
});

test("client page puts the balance first, lists billed horses, and keeps Archive off Edit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signedIn(page, { sms: true });
  await page.goto(`/workspace/billing/clients/${clientId}`);
  await expect(page.getByRole("heading", { name: /Saul Mendoza/ })).toBeVisible();
  const owes = page.getByText("Still owes");
  const textHead = page.getByRole("heading", { name: "Text client" });
  const owesBox = await owes.boundingBox();
  const textBox = await textHead.boundingBox();
  expect(owesBox && textBox && owesBox.y < textBox.y).toBeTruthy();
  await expect(page.getByRole("heading", { name: "Invoices" })).toBeVisible();
  await expect(page.getByText("Golden Gate")).toBeVisible();
  await expect(page.getByText("Red Canyon")).toBeVisible();
  await expect(page.getByText("Not an owner of any horse here")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Inventory" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New invoice" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "All clients" })).toBeVisible();
  await expect(page.getByText("Bill owners, get paid by card or bank")).toHaveCount(0);
  const edit = page.getByRole("button", { name: "Edit" });
  const archive = page.getByRole("button", { name: "Archive" });
  const editBox = await edit.boundingBox();
  const archiveBox = await archive.boundingBox();
  const owesBox2 = await owes.boundingBox();
  expect(editBox && archiveBox && owesBox2 && archiveBox.y > owesBox2.y + 80).toBeTruthy();
  await page.getByRole("textbox", { name: "Message" }).fill("Invoice is ready");
  await page.getByRole("button", { name: "Send text" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Send this text to Saul Mendoza?");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Text sent.")).toHaveCount(0);
});

test("new invoice and client page fit 390px without sideways overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signedIn(page);
  for (const path of ["/workspace/billing/invoices/new", `/workspace/billing/clients/${clientId}`]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
});

test("at 390px the new invoice form and client balance sit near the top", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signedIn(page);
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("combobox", { name: "Bill to" })).toBeVisible();
  const billTop = await page.getByRole("combobox", { name: "Bill to" }).evaluate((el) => el.getBoundingClientRect().top);
  expect(billTop).toBeLessThan(420);
  await page.goto(`/workspace/billing/clients/${clientId}`);
  await expect(page.getByText("Still owes")).toBeVisible();
  const owesTop = await page.getByText("Still owes").evaluate((el) => el.getBoundingClientRect().top);
  expect(owesTop).toBeLessThan(520);
});
