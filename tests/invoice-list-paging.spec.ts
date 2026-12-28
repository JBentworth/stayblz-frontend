import { expect, test, type Page } from "@playwright/test";

const stableId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Owner User", role: "member", email: "owner@example.test" };

const invoice = (n: number, createdAt: string) => ({
  id: `i${String(n).padStart(7, "0")}-1111-4111-8111-111111111111`,
  number: `BR-${String(n).padStart(4, "0")}`,
  status: "open",
  billTo: { name: "Joe Jones" },
  total: 10000,
  due: 10000,
  dueOn: "2099-12-15",
  issuedAt: createdAt,
  createdAt,
});

async function openInvoices(page: Page) {
  const asked: string[] = [];
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Bishop Racing",
        settings: { mode: "test", fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } }, payoutDelayDays: 2 },
        merchant: { status: "active", charges_enabled: true },
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 101, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 1,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/invoices") {
      asked.push(url.search);
      const before = url.searchParams.get("before");
      if (!before) {
        const invoices = Array.from({ length: 100 }, (_, i) => invoice(200 - i, `2026-12-20T12:${String(59 - (i % 60)).padStart(2, "0")}:00.000Z`));
        return json({ invoices, hasMore: true, nextBefore: invoices[99].createdAt, limit: 100 });
      }
      return json({ invoices: [invoice(100, "2026-11-01T12:00:00.000Z")], hasMore: false, nextBefore: null, limit: 100 });
    }
    return route.fulfill({ status: 403, json: { error: "Private" } });
  });
  await page.goto("/workspace/billing/invoices");
  return asked;
}

test("Barn Office invoice list loads the next page with the backend before cursor", async ({ page }) => {
  const asked = await openInvoices(page);
  await expect(page.getByRole("link", { name: "BR-0200" })).toBeVisible();
  await expect(page.getByRole("link", { name: "BR-0100" })).toHaveCount(0);
  await page.getByRole("button", { name: "Show older invoices" }).click();
  await expect(page.getByRole("link", { name: "BR-0100" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show older invoices" })).toHaveCount(0);
  expect(asked.some((q) => q.includes("before="))).toBe(true);
});
