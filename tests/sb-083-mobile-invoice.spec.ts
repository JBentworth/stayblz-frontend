import { expect, test, type Page } from "@playwright/test";

// SB-083: on a phone the invoice lines table pushed the AMOUNT column off the right edge of the card, and
// "Send invoice by text" could be pressed for a client with no phone number. Every API is mocked.

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID = "i1111111-1111-4111-8111-111111111111";
const CLIENT = "c1111111-1111-4111-8111-111111111111";
const line = (over: Record<string, unknown> = {}) => ({ id: "l1", category: "training", description: "Day rate, November training and care", quantity: 30, unit: 10000, shareBps: null, taxable: true, amount: 300000, horseId: null, horseName: "", serviceOn: null, chargeId: null, ...over });
const invoice = (over: Record<string, unknown> = {}) => ({
  id: ID, number: "BR-0007", issuer: "stable", kind: "stable", status: "open", stableId: STABLE, stableName: "Bishop Racing", clientId: CLIENT,
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "" },
  billTo: { name: "Joe Jones", email: "joe@example.test" },
  subtotal: 300000, discount: 0, couponCode: null, taxRateBps: 0, tax: 0, total: 300000, paid: 0, refunded: 0, due: 300000,
  allowCard: true, allowBank: true, memo: "", dueOn: "2099-12-15", issuedAt: "2026-11-30T12:00:00Z", paidAt: null, voidedAt: null,
  periodStart: null, periodEnd: null, inFlight: false, createdAt: "2026-11-30T12:00:00Z", payToken: "c".repeat(64), payments: [],
  lines: [line({ id: "l0", horseName: "Golden Gate", shareBps: 5000 }), line()],
  ...over,
});

async function open(page: Page, { inv = invoice(), clientPhone = "" as string | null }: { inv?: Record<string, unknown>; clientPhone?: string | null } = {}) {
  const texts: string[] = [];
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/features") return route.fulfill({ json: { sms: true } });
    if (path === `/api/workspace/billing/invoices/${ID}/sms`) {
      texts.push(path);
      return route.fulfill({ json: { id: "s1", segments: 1, billedCents: 5, from: "+15550100" } });
    }
    if (path === `/api/workspace/billing/clients/${CLIENT}/sms`) return route.fulfill({ json: { phone: clientPhone, optedOut: false, from: null, priceCentsPerSegment: 5, month: null, messages: [] } });
    if (path === `/api/workspace/billing/invoices/${ID}`) return route.fulfill({ json: { invoice: inv } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Bishop Racing", role: "owner" }] } });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto(`/workspace/billing/invoices/${ID}`);
  await expect(page.locator(".bl-invoice")).toBeVisible();
  return texts;
}

/** Every visible "Amount" label and amount value in the lines sits inside the card and the screen. */
async function amountsOnScreen(page: Page) {
  return page.locator(".bl-lines").evaluate((table) => {
    const card = table.closest(".bl-invoice")!.getBoundingClientRect();
    const wrap = table.closest(".bl-table-wrap")!;
    const problems: string[] = [];
    if (wrap.scrollWidth > wrap.clientWidth) problems.push(`lines scroll sideways by ${wrap.scrollWidth - wrap.clientWidth}px`);
    const shown: { text: string; left: number; right: number }[] = [];
    for (const td of Array.from(table.querySelectorAll<HTMLElement>('td[data-label="Amount"]'))) {
      const r = td.getBoundingClientRect();
      shown.push({ text: td.textContent ?? "", left: r.left, right: r.right });
      if (getComputedStyle(td, "::before").content.includes("Amount")) {
        shown.push({ text: "AMOUNT label", left: r.left, right: r.left + 60 });
      } else {
        const h = Array.from(table.querySelectorAll("th")).find((th) => th.textContent === "Amount")!.getBoundingClientRect();
        shown.push({ text: "AMOUNT header", left: h.left, right: h.right });
      }
    }
    for (const s of shown) {
      if (s.right > Math.min(card.right, window.innerWidth) + 0.5 || s.left < Math.max(card.left, 0) - 0.5) problems.push(`${s.text} is cut off (${Math.round(s.left)}-${Math.round(s.right)}, card ${Math.round(card.left)}-${Math.round(card.right)})`);
    }
    return { problems, count: shown.length };
  });
}

for (const width of [320, 375, 390, 430])
  test(`SB-083: at ${width}px every AMOUNT on the invoice detail is fully on screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const { problems, count } = await amountsOnScreen(page);
    expect(count).toBeGreaterThan(0);
    expect(problems).toEqual([]);
    await expect(page.locator('.bl-lines td[data-label="Amount"]').first()).toHaveText("$3,000.00");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

test("SB-083: a plain invoice with no horse or share still shows AMOUNT in full at 375px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await open(page, { inv: invoice({ lines: [line()] }) });
  expect((await amountsOnScreen(page)).problems).toEqual([]);
});

test("SB-083: desktop keeps the lines table with its AMOUNT column header", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await expect(page.locator(".bl-lines thead")).toBeVisible();
  expect(await page.locator(".bl-lines tbody tr").first().evaluate((tr) => getComputedStyle(tr).display)).toBe("table-row");
  expect((await amountsOnScreen(page)).problems).toEqual([]);
});

test("SB-083: printing keeps the lines as a table on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.emulateMedia({ media: "print" });
  expect(await page.locator(".bl-lines tbody tr").first().evaluate((tr) => getComputedStyle(tr).display)).toBe("table-row");
  await expect(page.locator(".bl-lines thead")).toBeVisible();
});

const textButton = (page: Page) => page.getByRole("button", { name: "Send invoice by text" });
const NOTE = "This client has no phone number, so a text cannot be sent.";

test("SB-083: Send invoice by text is disabled, with a note, when the client has no phone number", async ({ page }) => {
  const texts = await open(page, { clientPhone: "" });
  await expect(textButton(page)).toBeDisabled();
  await expect(page.getByText(NOTE)).toBeVisible();
  await textButton(page).click({ force: true });
  await page.waitForTimeout(300);
  expect(texts).toEqual([]);
});

test("SB-083: an invoice with no client and no phone on it disables Send invoice by text", async ({ page }) => {
  await open(page, { inv: invoice({ clientId: null }) });
  await expect(textButton(page)).toBeDisabled();
  await expect(page.getByText(NOTE)).toBeVisible();
});

test("SB-083: Send invoice by text stays on when the phone is only on the client record", async ({ page }) => {
  await open(page, { clientPhone: "801-555-0100" });
  await expect(textButton(page)).toBeEnabled();
  await expect(page.getByText(NOTE)).toHaveCount(0);
});

test("SB-083: Send invoice by text stays on when the invoice has the client's phone", async ({ page }) => {
  await open(page, { inv: invoice({ billTo: { name: "Joe Jones", phone: "801-555-0100" } }) });
  await expect(textButton(page)).toBeEnabled();
  await expect(page.getByText(NOTE)).toHaveCount(0);
});
