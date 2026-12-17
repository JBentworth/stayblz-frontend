import { test, expect, type Page, type Route } from "@playwright/test";
import { mkdirSync } from "node:fs";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const csv = [
  "client name,client email,invoice number,issue date,due date,description,amount,amount paid,balance due",
  "Ada Owner,ada@example.test,QB-10,2026-01-02,2026-02-01,Board,100.00,40.00,110.00",
  "Ada Owner,ada@example.test,QB-10,2026-01-02,2026-02-01,Vet,50.00,40.00,110.00",
  "Ada Owner,ada@example.test,QB-11,nope,2026-03-01,Board,10.00,0,10.00",
  "Ada Owner,ada@example.test,QB-9,2026-01-02,2026-02-01,Board,20.00,0,20.00",
].join("\n");

const preview = {
  counts: { ready: 1, error: 1, duplicate: 1 },
  totals: { invoices: 1, outstandingCents: 11000 },
  invoices: [
    { key: "qb10", status: "ready", reason: "", rows: [0, 1], invoice: { externalNumber: "QB-10", clientName: "Ada Owner", totalCents: 15000, paidCents: 4000, balanceCents: 11000, newClient: null } },
    { key: "qb11", status: "error", externalNumber: "QB-11", reason: "Issue date isn't a real date.", rows: [2] },
    { key: "qb9", status: "duplicate", externalNumber: "QB-9", reason: "This invoice number was already imported.", rows: [3] },
  ],
  result: null,
};

function invoice(over: Record<string, unknown> = {}) {
  return {
    id: "i1111111-1111-4111-8111-111111111111",
    number: "QB-10",
    externalNumber: "QB-10",
    source: "imported",
    remindersOn: false,
    issuer: "stable",
    kind: "stable",
    status: "open",
    stableId: stable,
    billTo: { name: "Ada Owner", email: "ada@example.test" },
    subtotal: 15000,
    discount: 0,
    taxRateBps: 0,
    tax: 0,
    total: 15000,
    paid: 4000,
    refunded: 0,
    due: 11000,
    allowCard: true,
    allowBank: true,
    memo: "",
    dueOn: "2026-02-01",
    issuedAt: "2026-01-02T12:00:00Z",
    paidAt: null,
    inFlight: false,
    createdAt: "2026-12-17T12:00:00Z",
    ...over,
  };
}

async function openInvoices(page: Page) {
  let imported = false;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/session" || path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Ada", role: "member", email: "m@example.test" }, passSeconds: 3600 } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ status: 503, json: { error: "Billing is temporarily unavailable." } });
    if (path === "/api/workspace/billing/invoices/import" && method === "POST") {
      const body = route.request().postDataJSON() as { commit?: boolean };
      if (body.commit) {
        imported = true;
        return route.fulfill({ json: { ...preview, result: { added: 1, skipped: 1, failed: 1 } } });
      }
      return route.fulfill({ json: preview });
    }
    if (path === "/api/workspace/billing/invoices")
      return route.fulfill({ json: { invoices: imported ? [invoice()] : [] } });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto("/workspace/billing/invoices");
  await expect(page.getByRole("button", { name: "Import invoices" })).toBeVisible();
}

test("importing invoices shows an error, a duplicate, and then the imported list", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await openInvoices(page);
  await page.getByRole("button", { name: "Import invoices" }).click();
  await page.locator(".bl-drop input").setInputFiles({ name: "invoices.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Check file" }).click();
  await expect(page.getByText("Issue date isn't a real date.")).toBeVisible();
  await expect(page.getByText("This invoice number was already imported.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add 1 invoice" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/invoice-import-preview-1280.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/invoice-import-preview-390.png" });
  await page.getByRole("button", { name: "Add 1 invoice" }).click();
  await expect(page.getByText("1 added · 1 skipped · 1 failed")).toBeVisible();
  await page.locator(".dlg-actions").getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Imported" }).click();
  await expect(page.getByRole("link", { name: "QB-10" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/invoice-import-list-1280.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/invoice-import-list-390.png" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
