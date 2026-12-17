import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const id = "9063a022-2b25-4e0d-b0b3-29800ebf4ea2";

function invoice(over: Record<string, unknown> = {}) {
  return {
    id,
    number: "BR-1042",
    issuer: "stable",
    kind: "stable",
    status: "open",
    stableId: stable,
    billTo: { name: "Joe Jones", email: "joe@example.test" },
    subtotal: 25000,
    discount: 0,
    taxRateBps: 0,
    tax: 0,
    total: 25000,
    paid: 0,
    refunded: 0,
    due: 25000,
    allowCard: true,
    allowBank: true,
    memo: "",
    dueOn: "2026-12-20",
    issuedAt: "2026-12-01T12:00:00Z",
    paidAt: null,
    inFlight: false,
    createdAt: "2026-12-01T12:00:00Z",
    payToken: "c".repeat(64),
    lines: [{ id: "l1", category: "board", description: "December board", quantity: 1, unit: 25000, amount: 25000, horseName: "Fast Colt" }],
    payments: [],
    ...over,
  };
}

const paidInvoice = invoice({
  status: "paid",
  paid: 25000,
  due: 0,
  paidAt: "2026-12-17T12:00:00Z",
  payToken: null,
  autoCollect: false,
  payments: [
    {
      id: "p1",
      invoiceId: id,
      channel: "offline",
      offlineKind: "check",
      reference: "1042",
      note: "Left at the office",
      receivedOn: "2026-12-17",
      amount: 25000,
      refunded: 0,
      status: "succeeded",
      failureCode: null,
      createdAt: "2026-12-17T18:00:00Z",
    },
  ],
});

async function openInvoice(page: Page, current = invoice()) {
  let shown = current;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/session" || path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Ada", role: "member", email: "m@example.test" }, passSeconds: 3600 } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ status: 503, json: { error: "Billing is temporarily unavailable." } });
    if (path === `/api/workspace/billing/invoices/${id}/payments` && method === "POST") {
      shown = paidInvoice;
      return route.fulfill({ json: { payment: paidInvoice.payments[0], invoice: paidInvoice, paid: true } });
    }
    if (path === `/api/workspace/billing/invoices/${id}`) return route.fulfill({ json: { invoice: shown } });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto(`/workspace/billing/invoices/${id}`);
  await expect(page.getByRole("button", { name: "Record payment" })).toBeVisible();
}

test("record payment sheet and the paid invoice history", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await openInvoice(page);
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("button", { name: "Check", pressed: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Zelle/Venmo" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/record-payment-1280.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  const overflowSheet = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflowSheet).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "/opt/cursor/artifacts/record-payment-390.png" });
  await page.getByRole("button", { name: "Record payment" }).last().click();
  await expect(page.locator("#sb-history-h")).toBeVisible();
  await expect(page.getByText("Left at the office")).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/recorded-invoice-1280.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  const overflowPaid = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflowPaid).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "/opt/cursor/artifacts/recorded-invoice-390.png" });
});
