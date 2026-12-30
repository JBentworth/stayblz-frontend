import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { payShareHtml } from "../src/share/payOg";
import { parsePayPreview } from "../src/share/payPreview";

const TOKEN = "k7Qm2nX9pL4vR8wY3tZ1uA";
const ARTIFACTS = "/opt/cursor/artifacts";

const invoice = {
  id: "i1111111-1111-4111-8111-111111111111",
  number: "SQR-0006",
  issuer: "stable",
  kind: "stable",
  status: "open",
  stableId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  stableName: "Supreme Q Racing",
  from: { name: "Supreme Q Racing", email: "office@supremeqracing.com", phone: "" },
  billTo: { name: "Saul Mendoza", email: "saul@example.test" },
  subtotal: 68000,
  discount: 0,
  couponCode: null,
  taxRateBps: 0,
  tax: 0,
  total: 68000,
  paid: 0,
  refunded: 0,
  due: 68000,
  allowCard: true,
  allowBank: true,
  memo: "",
  dueOn: "2026-05-04",
  issuedAt: "2026-12-10T12:00:00Z",
  paidAt: null,
  voidedAt: null,
  periodStart: null,
  periodEnd: null,
  inFlight: false,
  createdAt: "2026-12-10T12:00:00Z",
  lines: [{ id: "l1", category: "board", description: "Board", quantity: 1, unit: 68000, shareBps: 10000, taxable: false, amount: 68000, horseId: null, horseName: null, serviceOn: "2026-12-01", chargeId: null }],
  payments: [],
};

async function mockPay(page: Page, { paid = false, selfServe = true }: { paid?: boolean; selfServe?: boolean } = {}) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: { smsSelfServeNumbers: selfServe } });
    if (path === `/api/pay/${TOKEN}`) {
      return route.fulfill({
        json: {
          invoice: paid ? { ...invoice, status: "paid", paid: 68000, due: 0, paidAt: "2026-12-12T12:00:00Z" } : invoice,
          signedIn: false,
          canPayOnline: true,
          processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
        },
      });
    }
    if (path === "/api/pay/processor") {
      return route.fulfill({ json: { processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } } });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
}

async function shot(page: Page, name: string) {
  mkdirSync(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage: true, animations: "disabled" });
}

async function cardWidths(page: Page) {
  return page.locator(".pay-sheet .bl-pay-grid > *").evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      const parent = node.parentElement?.getBoundingClientRect();
      return { width: box.width, parent: parent?.width ?? 0 };
    }),
  );
}

test("the public pay page shows the barn, amount due, lines, Pay, and Stayblz footer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPay(page);
  await page.goto(`/pay/${TOKEN}`);
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(page.locator(".pay-sheet-brand p")).toHaveText("SQR-0006");
  await expect(page.locator("#pay-due-h")).toHaveText("Amount due");
  await expect(page.getByText("$680.00").first()).toBeVisible();
  await expect(page.getByText("Board")).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay \$680\.00/ })).toBeVisible();
  const payWith = page.getByRole("radiogroup", { name: "Pay with" });
  await expect(payWith.getByRole("radio").nth(0)).toHaveAttribute("aria-label", "Bank account (ACH)");
  await expect(page.getByRole("radio", { name: "Bank account (ACH)" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Lowest fee")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Card" })).toHaveAttribute("aria-checked", "false");
  await shot(page, "pay-page-ach-390");
  await expect(page.locator(".pay-sheet-chip")).toHaveText("Due");
  await expect(page.getByText("Powered by Stayblz")).toBeVisible();
  await expect(page.getByText("PAY A BILL")).toHaveCount(0);
  await expect(page.getByText("68000")).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("pay cards stay full width at 390 and 768", async ({ page }) => {
  await mockPay(page);
  for (const width of [390, 768] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/pay/${TOKEN}`);
    await expect(page.locator("#pay-due-h")).toBeVisible();
    const cards = await cardWidths(page);
    expect(cards.length).toBeGreaterThan(1);
    for (const card of cards) {
      expect(card.parent - card.width).toBeLessThanOrEqual(1);
    }
  }
});

test("a paid pay page shows one receipt and one print action", async ({ page }) => {
  await mockPay(page, { paid: true });
  await page.goto(`/pay/${TOKEN}`);
  await expect(page.locator(".pay-sheet-chip")).toHaveText("Paid");
  await expect(page.getByText("Board")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toHaveCount(1);
});

test("flag off keeps the previous pay page", async ({ page }) => {
  await mockPay(page, { selfServe: false });
  await page.goto(`/pay/${TOKEN}`);
  await expect(page.getByText("PAY A BILL", { exact: true })).toBeVisible();
  await expect(page.locator(".pay-sheet")).toHaveCount(0);
  await expect(page).toHaveTitle(/Invoice from Supreme Q Racing/);
  await expect(page.getByRole("radio", { name: "Bank account (ACH)" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Lowest fee")).toBeVisible();
});

test("screenshots of the unpaid and paid pay page", async ({ page }) => {
  test.setTimeout(180_000);
  const preview = parsePayPreview({
    barnName: "Supreme Q Racing",
    invoiceNumber: "SQR-0006",
    amountDueCents: 68000,
    dueOn: "2026-05-04",
    status: "open",
  });
  const html = payShareHtml(TOKEN, preview, true);
  const widths = [390, 768, 1280, 1440] as const;
  const themes = ["light", "dark"] as const;
  for (const theme of themes) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
      await mockPay(page);
      await page.goto(`/pay/${TOKEN}`);
      await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
      await expect(page.getByRole("radio", { name: "Bank account (ACH)" })).toHaveAttribute("aria-checked", "true");
      await shot(page, `pay-page-unpaid-${width}-${theme}`);
      await mockPay(page, { paid: true });
      await page.goto(`/pay/${TOKEN}`);
      await expect(page.locator(".pay-sheet-chip")).toHaveText("Paid");
      await shot(page, `pay-page-paid-${width}-${theme}`);
      await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:#111;color:#fff;font-family:sans-serif;padding:24px">
        <p style="opacity:.7;margin:0 0 12px">Link preview</p>
        <div style="max-width:420px;border-radius:16px;overflow:hidden;background:#fff;color:#0b1324">
          <img src="/images/og-pay.png" alt="" style="display:block;width:100%;height:auto" />
          <div style="padding:12px 14px">
            <strong>Supreme Q Racing invoice SQR-0006</strong>
            <p style="margin:6px 0 0;color:#334155">$680.00 due May 4, 2026.</p>
          </div>
        </div>
        <pre style="white-space:pre-wrap;font-size:12px;opacity:.8">${html.replace(/</g, "&lt;")}</pre>
      </body></html>`);
      await shot(page, `pay-link-preview-${width}-${theme}`);
    }
  }
});
