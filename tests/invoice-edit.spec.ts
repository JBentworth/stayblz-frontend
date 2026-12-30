import { expect, test, type Page } from "@playwright/test";

// Barn Office can edit a sent, unpaid invoice. Every API is mocked.

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID = "i1111111-1111-4111-8111-111111111111";
const CLIENT = "c1111111-1111-4111-8111-111111111111";
const CHARGE = "h1111111-1111-4111-8111-111111111111";
const STAMP = "2026-12-29T20:00:00.000Z";
const TOKEN = "c".repeat(64);

const invoice = (over: Record<string, unknown> = {}) => ({
  id: ID,
  number: "SQR-0006",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: STABLE,
  stableName: "Supreme Q Racing",
  clientId: CLIENT,
  from: { name: "Supreme Q Racing", email: "jason@supremeqracing.com", phone: "" },
  billTo: { name: "Savannah Canales", email: "bcracingstables84631@gmail.com", phone: "" },
  subtotal: 313920,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 313920,
  paid: 0,
  refunded: 0,
  due: 313920,
  allowCard: true,
  allowBank: true,
  memo: "",
  dueOn: "2026-12-29",
  issuedAt: "2026-12-29T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-28T12:00:00Z",
  updatedAt: STAMP,
  payToken: TOKEN,
  payments: [],
  canEdit: true,
  editBlockedReason: null,
  lines: [
    {
      id: "l1",
      category: "supplies",
      description: "1/2 Hay Split",
      quantity: 1,
      unit: 313920,
      shareBps: null,
      taxable: false,
      amount: 313920,
      horseId: "hrs11111-1111-4111-8111-111111111111",
      horseName: "Night Owl",
      serviceOn: "2026-12-20",
      shareBps: null,
      chargeId: CHARGE,
    },
  ],
  events: [],
  test: false,
  livemode: true,
  ...over,
});

const overview = {
  role: "owner",
  stableName: "Supreme Q Racing",
  settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: STABLE, status: "active", charges_enabled: true, legal_name: "Supreme Q Racing", business_type: "company", email: "", phone: "", statement_name: "SUPREME", payout: { bankName: "Bank", last4: "6789" }, invoice_prefix: "SQR", next_number: 7, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: false },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 313920, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

async function openInvoice(
  page: Page,
  {
    inv = invoice(),
    put,
    horses = [{ id: "hrs11111-1111-4111-8111-111111111111", name: "Night Owl", owners: [], billedBps: 0 }],
  }: {
    inv?: Record<string, unknown>;
    put?: (body: Record<string, unknown>) => { status: number; json: unknown };
    horses?: { id: string; name: string; owners: unknown[]; billedBps: number }[];
  } = {},
) {
  const puts: Record<string, unknown>[] = [];
  let current = { ...inv };
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === `/api/workspace/billing/invoices/${ID}` && req.method() === "PUT") {
      const body = (req.postDataJSON?.() ?? {}) as Record<string, unknown>;
      puts.push(body);
      if (put) {
        const answer = put(body);
        return route.fulfill({ status: answer.status, json: answer.json });
      }
      const lines = Array.isArray(body.lines) ? (body.lines as { quantity: number; unitCents: number; description: string; category: string; chargeId?: string | null; serviceOn?: string | null; taxable?: boolean }[]) : [];
      const total = lines.reduce((n, line) => n + Math.round(line.quantity * line.unitCents), 0);
      current = invoice({
        ...current,
        memo: body.memo,
        dueOn: body.dueOn,
        total,
        due: total,
        subtotal: total,
        updatedAt: "2026-12-29T21:00:00.000Z",
        lines: lines.map((line, i) => ({
          id: `n${i}`,
          category: line.category,
          description: line.description,
          quantity: line.quantity,
          unit: line.unitCents,
          shareBps: null,
          taxable: !!line.taxable,
          amount: Math.round(line.quantity * line.unitCents),
          horseId: null,
          horseName: "",
          serviceOn: line.serviceOn ?? null,
          chargeId: line.chargeId ?? null,
        })),
      });
      return route.fulfill({ json: { invoice: current } });
    }
    if (path === `/api/workspace/billing/invoices/${ID}`) return route.fulfill({ json: { invoice: current } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses } });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [{ id: CLIENT, name: "Savannah Canales", email: "bcracingstables84631@gmail.com", phone: "", company: "", notes: "", archived: false }] } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Jason Berry", role: "member", email: "jason@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] } });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.locator(".bl-invoice")).toBeVisible({ timeout: 20_000 });
  return { puts, current: () => current };
}

test("an open unpaid invoice with canEdit shows Edit; older backends show nothing", async ({ page }) => {
  await openInvoice(page);
  await expect(page.getByRole("button", { name: "Edit" })).toBeVisible();

  await openInvoice(page, { inv: invoice({ canEdit: undefined, editBlockedReason: undefined, updatedAt: undefined }) });
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(page.getByText("can't be edited")).toHaveCount(0);
});

test("a blocked open invoice shows the reason quietly; paid invoices and database wording stay hidden", async ({ page }) => {
  await openInvoice(page, { inv: invoice({ canEdit: false, editBlockedReason: "A payment for this invoice is in progress, so it can't be edited." }) });
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(page.getByText("A payment for this invoice is in progress, so it can't be edited.")).toBeVisible();

  await openInvoice(page, { inv: invoice({ canEdit: false, editBlockedReason: "Editing a sent invoice isn't available until the database update is applied." }) });
  await expect(page.getByText("database update")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);

  await openInvoice(page, { inv: invoice({ status: "paid", paid: 313920, due: 0, canEdit: false, editBlockedReason: "This invoice is paid, so it can't be edited." }) });
  await expect(page.getByText("This invoice is paid, so it can't be edited.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
});

test("editing hay quantity updates the live total, keeps chargeId, and PUTs confirm with the GET updatedAt", async ({ page }) => {
  const { puts } = await openInvoice(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Edit SQR-0006" })).toBeVisible();
  await expect(page.getByText("Savannah Canales")).toBeVisible();
  await expect(page.getByLabel("Bill to")).toHaveCount(0);
  await expect(page.getByLabel("Price each ($)")).toBeVisible();
  await page.getByLabel("Qty").fill("12");
  await expect(page.locator(".bl-totals .is-total")).toContainText("$37,670.40");
  await expect(page.getByRole("button", { name: "Keep $3,139.20 total" })).toBeVisible();
  await page.getByLabel("Note to the client").fill("12 bales");
  await page.getByRole("button", { name: "Save changes" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("The total changes from $3,139.20 to $37,670.40");
  await expect(ask).toContainText("The client isn't notified");
  await expect(ask).toContainText("The same pay link shows the update");
  expect(puts).toEqual([]);
  await ask.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => puts.length).toBe(1);
  expect(puts[0]).toMatchObject({
    confirm: true,
    updatedAt: STAMP,
    memo: "12 bales",
    dueOn: "2026-12-29",
  });
  expect(puts[0].updatedAt).toBe(STAMP);
  const lines = puts[0].lines as { chargeId: string; horseId: string; serviceOn: string; shareBps: number; taxable: boolean; unitCents: number; quantity: number; description: string }[];
  expect(lines[0]).toMatchObject({
    chargeId: CHARGE,
    horseId: "hrs11111-1111-4111-8111-111111111111",
    serviceOn: "2026-12-20",
    shareBps: null,
    taxable: false,
    unitCents: 313920,
    quantity: 12,
    description: "1/2 Hay Split",
  });
  await expect(page.getByText("SQR-0006 was updated.")).toBeVisible();
  await expect(page.locator(".bl-invoice")).toContainText("$37,670.40");
});

test("invoice_changed offers reload and keeps the typed quantity; other errors keep the form", async ({ page }) => {
  let fail: "changed" | "paid" = "changed";
  const { puts } = await openInvoice(page, {
    put: () =>
      fail === "changed"
        ? { status: 409, json: { code: "invoice_changed", error: "This invoice changed. Reload it and try again." } }
        : { status: 409, json: { code: "invoice_paid", error: "This invoice is paid, so it can't be edited." } },
  });
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Qty").fill("8");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert")).toContainText("This invoice changed");
  await expect(page.getByLabel("Qty")).toHaveValue("8");
  await expect(page.getByRole("button", { name: "Reload invoice" })).toBeVisible();
  fail = "paid";
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert")).toContainText("This invoice is paid, so it can't be edited.");
  await expect(page.getByLabel("Qty")).toHaveValue("8");
  expect(puts.length).toBe(2);
});

test("changing qty can keep the original line total, and an unchanged total says so", async ({ page }) => {
  const { puts } = await openInvoice(page);
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Qty").fill("12");
  await expect(page.locator(".bl-totals .is-total")).toContainText("$37,670.40");
  await page.getByRole("button", { name: "Keep $3,139.20 total" }).click();
  await expect(page.getByLabel("Price each ($)")).toHaveValue("261.60");
  await expect(page.locator(".bl-totals .is-total")).toContainText("$3,139.20");
  await page.getByRole("button", { name: "Save changes" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("The total stays $3,139.20.");
  await expect(ask).toContainText("The client isn't notified");
  await ask.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => puts.length).toBe(1);
  expect((puts[0].lines as { quantity: number; unitCents: number }[])[0]).toMatchObject({ quantity: 12, unitCents: 26160 });
});

test("a kept line keeps its horse even when that horse is missing from the loaded list", async ({ page }) => {
  const { puts } = await openInvoice(page, { horses: [] });
  await page.getByRole("button", { name: "Edit" }).click();
  const horse = page.locator(".bl-line-row select").nth(1);
  await expect(horse).toHaveValue("hrs11111-1111-4111-8111-111111111111");
  await expect(horse).toContainText("Night Owl");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => puts.length).toBe(1);
  expect((puts[0].lines as { horseId: string }[])[0].horseId).toBe("hrs11111-1111-4111-8111-111111111111");
});

test("draft and new invoice send confirmations say a sent unpaid invoice can be edited later", async ({ page }) => {
  await openInvoice(page, { inv: invoice({ status: "draft", number: null, canEdit: true, payToken: null }) });
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("You can edit it later while it is unpaid.");
  await expect(page.getByRole("alertdialog")).not.toContainText("Sent invoices can't be edited");
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();

  await openInvoice(page, { inv: invoice({ status: "draft", number: null, canEdit: undefined, payToken: null }) });
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("You can edit it later while it is unpaid.");
  await expect(page.getByRole("alertdialog")).not.toContainText("Sent invoices can't be edited");
});

test("a brand-new invoice send confirmation says it can be edited later while unpaid", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [{ id: CLIENT, name: "Savannah Canales", email: "bcracingstables84631@gmail.com", phone: "", company: "", notes: "", archived: false }] } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Jason Berry", role: "member", email: "jason@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] } });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("option", { name: /Savannah Canales/ }).click();
  await page.getByLabel("Description").fill("1/2 Hay Split");
  await page.getByLabel("Price ($)").fill("3139.20");
  await page.getByRole("button", { name: "Save and send" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("You can edit it later while it is unpaid.");
  await expect(page.getByRole("alertdialog")).not.toContainText("Sent invoices can't be edited");
});

test("at 390px Edit is visible and the editor does not scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openInvoice(page);
  await expect(page.getByRole("button", { name: "Edit" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Qty")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("pay link 409 invoice_changed reloads the bill and quote", async ({ page }) => {
  let due = 313920;
  const quotes: unknown[] = [];
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === `/api/pay/${TOKEN}`) {
      return route.fulfill({
        json: {
          invoice: invoice({ due, total: due, subtotal: due }),
          signedIn: false,
          canPayOnline: true,
          processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
          cardFee: { label: "Card processing fee", percentBps: 290, fixedCents: 30, maxBps: 300, blockedStates: ["CT", "MA"], creditCardsOnly: true },
        },
      });
    }
    if (path === `/api/pay/${TOKEN}/quote`) {
      quotes.push(req.postDataJSON?.() ?? {});
      const fee = Math.round(due * 0.029) + 30;
      return route.fulfill({ json: { invoiceCents: due, cardFeeCents: fee, totalCents: due + fee, collecting: true, funding: "credit", feeTermsVersion: "card-surcharge" } });
    }
    if (path === `/api/pay/${TOKEN}/pay`) {
      due = 1256640;
      return route.fulfill({ status: 409, json: { code: "invoice_changed", error: "This invoice changed. Refresh and confirm the new total before paying." } });
    }
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.goto(`/pay/${TOKEN}`);
  const box = page.getByRole("complementary", { name: "Payment" });
  await box.getByRole("radio", { name: "Card" }).click();
  await box.getByLabel("Card number").fill("4242 4242 4242 4242");
  await box.getByLabel("Expiry").fill("12/34");
  await box.getByLabel("Security code").fill("123");
  await box.getByLabel("Name on the card").fill("Savannah Canales");
  await expect(box.getByRole("button", { name: /^Pay \$/ })).toBeVisible();
  const quotesBefore = quotes.length;
  await box.getByRole("button", { name: /^Pay \$/ }).click();
  await expect(page.getByText("This invoice changed. The new total is shown. Check it and pay again.")).toBeVisible();
  await expect(page.locator(".bl-invoice")).toContainText("$12,566.40");
  await expect.poll(() => quotes.length).toBeGreaterThan(quotesBefore);
});

test("charge-a-card dialog 409 invoice_changed reloads the invoice and quote", async ({ page }) => {
  let due = 313920;
  const quotes: unknown[] = [];
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === `/api/workspace/billing/invoices/${ID}/quote`) {
      quotes.push(req.postDataJSON?.() ?? {});
      return route.fulfill({ json: { invoiceCents: due, cardFeeCents: 0, totalCents: due, collecting: false } });
    }
    if (path === `/api/workspace/billing/invoices/${ID}/payments` && req.method() === "POST") {
      due = 1256640;
      return route.fulfill({ status: 409, json: { code: "invoice_changed", error: "This invoice changed. Reload it and try again." } });
    }
    if (path === `/api/workspace/billing/invoices/${ID}`) return route.fulfill({ json: { invoice: invoice({ due, total: due, subtotal: due }) } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Jason Berry", role: "member", email: "jason@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] } });
    if (path === "/api/pay/processor") return route.fulfill({ json: { processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } } });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await page.getByRole("button", { name: "Charge a card" }).click();
  const dialog = page.getByRole("dialog", { name: "Charge a card" });
  await dialog.getByRole("radio", { name: "Card by phone" }).click();
  await dialog.getByLabel("Card number").fill("4242 4242 4242 4242");
  await dialog.getByLabel("Expiry").fill("12/34");
  await dialog.getByLabel("Security code").fill("123");
  await dialog.getByLabel("Name on the card").fill("Savannah Canales");
  await dialog.getByRole("button", { name: /^Charge / }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /^Charge / }).click();
  await expect(dialog.getByText("This invoice changed. The new total is shown. Check it and try again.")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: /\$12,566.40 due/ })).toBeVisible();
});
