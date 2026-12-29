import { expect, test, type Page } from "@playwright/test";

// Barn Office bad-debt write-off. Every API is mocked: these tests prove the pages, not the live backend.

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID = "i1111111-1111-4111-8111-111111111111";
const invoice = (over: Record<string, unknown> = {}) => ({
  id: ID,
  number: "BR-0007",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: STABLE,
  stableName: "Bishop Racing",
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "" },
  billTo: { name: "Joe Jones", email: "joe@example.test" },
  subtotal: 143250,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 143250,
  paid: 0,
  refunded: 0,
  due: 143250,
  allowCard: true,
  allowBank: true,
  memo: "",
  dueOn: "2099-12-15",
  issuedAt: "2026-11-30T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  writtenOffAt: null,
  writeOffReason: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-11-30T12:00:00Z",
  payToken: "c".repeat(64),
  payments: [],
  lines: [{ id: "l1", category: "training", description: "Day rate, November", quantity: 30, unit: 4775, shareBps: null, taxable: false, amount: 143250, horseId: null, horseName: "", serviceOn: null, chargeId: null }],
  events: [],
  ...over,
});

const overview = {
  role: "owner",
  stableName: "Bishop Racing",
  settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
  merchant: { stable_id: STABLE, status: "active", charges_enabled: true, legal_name: "Bishop Racing LLC", business_type: "company", email: "", phone: "", statement_name: "BISHOP", payout: { bankName: "Stayblz Test Bank", last4: "6789" }, invoice_prefix: "BR", next_number: 8, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: true },
  balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
  invoices: { drafts: 0, open: 1, openTotal: 143250, overdue: 0, overdueTotal: 0, paid30: 0 },
  charges: { unbilled: 0, unbilledTotal: 0 },
  clients: 1,
  recentPayments: [],
};

async function signedIn(page: Page, handle: (path: string, url: URL, method: string, body: unknown, headers: Record<string, string>) => unknown) {
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const body = req.postDataJSON?.() ?? null;
    const answered = handle(path, url, req.method(), body, req.headers());
    if (answered !== undefined) return route.fulfill(answered as { json?: unknown; status?: number });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Owner User", role: "member", email: "owner@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Bishop Racing", role: "owner" }] } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: overview });
    if (path === "/api/features") return route.fulfill({ json: { aiCollections: true } });
    return route.fulfill({ status: 200, json: {} });
  });
}

test("an open invoice offers Write off beside Cancel, and confirming posts the optional reason", async ({ page }) => {
  let current = invoice();
  const posts: { path: string; body: unknown; stable: string | undefined }[] = [];
  await signedIn(page, (path, _url, method, body, headers) => {
    if (path === `/api/workspace/billing/invoices/${ID}` && method === "GET") return { json: { invoice: current } };
    if (path === `/api/workspace/billing/invoices/${ID}/write-off` && method === "POST") {
      posts.push({ path, body, stable: headers["x-stayblz-stable"] });
      current = invoice({
        status: "uncollectible",
        due: 0,
        writtenOffAt: "2026-12-26T18:00:00Z",
        writeOffReason: "Uncollectible balance — for tax records",
        events: [{ event: "invoice.written_off", at: "2026-12-26T18:00:00Z", detail: {} }],
      });
      return { json: { invoice: current } };
    }
    return undefined;
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.getByRole("button", { name: "Cancel invoice" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Write off" })).toBeVisible();
  await page.getByRole("button", { name: "Write off" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("clears the remaining $1,432.50 out of open receivables");
  await expect(dialog).toContainText("bad debt for accounting and taxes");
  await expect(dialog).toContainText("The client is not emailed");
  await expect(dialog.getByPlaceholder("Uncollectible balance — for tax records")).toBeVisible();
  await dialog.getByLabel("Reason / note").fill("Uncollectible balance — for tax records");
  await dialog.getByRole("button", { name: "Write off" }).click();
  await expect(page.getByText("BR-0007 was written off as bad debt.")).toBeVisible();
  await expect(page.locator(".bl-invoice .bl-pill").filter({ hasText: "Written off" })).toBeVisible();
  await expect(page.getByText("Write-off note")).toBeVisible();
  await expect(page.getByText("Uncollectible balance — for tax records")).toBeVisible();
  await expect(page.getByRole("button", { name: "Write off" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel invoice" })).toHaveCount(0);
  expect(posts).toEqual([{ path: `/api/workspace/billing/invoices/${ID}/write-off`, body: { reason: "Uncollectible balance — for tax records" }, stable: STABLE }]);
  await page.getByText("History").click();
  await expect(page.getByText("Written off as bad debt", { exact: true })).toBeVisible();
});

test("an overdue invoice with a remaining balance can still be written off", async ({ page }) => {
  await signedIn(page, (path) => {
    if (path === `/api/workspace/billing/invoices/${ID}`) return { json: { invoice: invoice({ dueOn: "2020-01-15" }) } };
    return undefined;
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.locator(".bl-invoice .bl-pill").filter({ hasText: "Overdue" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Write off" })).toBeVisible();
});

test("a paid invoice has no Write off button", async ({ page }) => {
  await signedIn(page, (path) => {
    if (path === `/api/workspace/billing/invoices/${ID}`) {
      return { json: { invoice: invoice({ status: "paid", paid: 143250, due: 0, paidAt: "2026-12-01T18:00:00Z" }) } };
    }
    return undefined;
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.locator(".bl-invoice")).toBeVisible();
  await expect(page.getByRole("button", { name: "Write off" })).toHaveCount(0);
});

test("a written-off invoice shows the badge, date, and reason", async ({ page }) => {
  await signedIn(page, (path) => {
    if (path === `/api/workspace/billing/invoices/${ID}`) {
      return {
        json: {
          invoice: invoice({
            status: "uncollectible",
            due: 0,
            writtenOffAt: "2026-12-26T18:00:00Z",
            writeOffReason: "Client closed the barn account",
            events: [{ event: "invoice.written_off", at: "2026-12-26T18:00:00Z", detail: {} }],
          }),
        },
      };
    }
    return undefined;
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.locator(".bl-invoice .bl-pill").filter({ hasText: "Written off" })).toBeVisible();
  await expect(page.locator(".bl-invoice-dates")).toContainText("Written off");
  await expect(page.locator(".bl-invoice-dates")).toContainText("Dec 26, 2026");
  await expect(page.getByText("Write-off note")).toBeVisible();
  await expect(page.getByText("Client closed the barn account")).toBeVisible();
  await expect(page.getByText("Not collected")).toHaveCount(0);
});

test("a missing write-off route leaves the invoice open and says write-off is not available", async ({ page }) => {
  await signedIn(page, (path, _url, method) => {
    if (path === `/api/workspace/billing/invoices/${ID}` && method === "GET") return { json: { invoice: invoice() } };
    if (path === `/api/workspace/billing/invoices/${ID}/write-off` && method === "POST") {
      return { status: 404, json: { error: "Route not found.", code: "route_not_found" } };
    }
    return undefined;
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await page.getByRole("button", { name: "Write off" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Write off" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Write-off isn't available on this server yet. The invoice was not changed.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator(".bl-invoice .bl-pill").filter({ hasText: "Due" })).toBeVisible();
  await expect(page.locator("#workspace-content").getByRole("button", { name: "Write off" })).toBeVisible();
});

test("an unapplied write-off migration leaves the invoice open and says write-off is not ready", async ({ page }) => {
  await signedIn(page, (path, _url, method) => {
    if (path === `/api/workspace/billing/invoices/${ID}` && method === "GET") return { json: { invoice: invoice() } };
    if (path === `/api/workspace/billing/invoices/${ID}/write-off` && method === "POST") {
      return { status: 503, json: { error: "Write-off is waiting for database setup.", code: "schema_pending" } };
    }
    return undefined;
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await page.getByRole("button", { name: "Write off" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Write off" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Write-off isn't ready yet. The invoice was not changed.");
  await expect(page.locator(".bl-invoice .bl-pill").filter({ hasText: "Due" })).toBeVisible();
});

test("the invoices list has a Written off filter that asks for uncollectible invoices", async ({ page }) => {
  const asked: string[] = [];
  await signedIn(page, (path, url) => {
    if (path === "/api/workspace/billing/invoices") {
      asked.push(url.search);
      const status = url.searchParams.get("status");
      if (status === "uncollectible") {
        return { json: { invoices: [invoice({ status: "uncollectible", due: 0, writtenOffAt: "2026-12-26T18:00:00Z", writeOffReason: "For the CPA" })] } };
      }
      return { json: { invoices: [invoice()] } };
    }
    return undefined;
  });
  await page.goto("/workspace/billing/invoices");
  const chips = page.getByRole("group", { name: "Show" });
  await expect(chips.getByRole("button", { name: "Cancelled" })).toBeVisible();
  await expect(chips.getByRole("button", { name: "Written off" })).toBeVisible();
  await expect(chips.getByRole("button", { name: "Collections" })).toBeVisible();
  const labels = await chips.getByRole("button").allTextContents();
  expect(labels.indexOf("Written off")).toBe(labels.indexOf("Cancelled") + 1);
  expect(labels.indexOf("Collections")).toBe(labels.indexOf("Written off") + 1);
  await chips.getByRole("button", { name: "Written off" }).click();
  await expect(page.locator(".bl-pill").filter({ hasText: "Written off" })).toBeVisible();
  expect(asked.some((q) => q.includes("status=uncollectible"))).toBe(true);
});
