import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

// "Print or save as PDF" on an invoice. Computers open the browser's print window; an iPhone gets a real PDF in its share
// sheet, because printing a page does nothing there once Stayblz is on the Home Screen. Every API is mocked, and the
// iPhone is Chromium with an iPhone's name and a pretend share sheet: the real one still needs a hand test on a phone.

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const ANDROID_APP = "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ID = "i1111111-1111-4111-8111-111111111111";
const line = (over: Record<string, unknown> = {}) => ({ id: "l1", category: "training", description: "Day rate", quantity: 2, unit: 10000, shareBps: null, taxable: true, amount: 20000, horseId: null, horseName: "", serviceOn: null, chargeId: null, ...over });
const invoice = (over: Record<string, unknown> = {}) => ({
  id: ID, number: "BR-0007", issuer: "stable", kind: "stable", status: "open", stableId: STABLE, stableName: "Bishop Racing",
  from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "555-0100" },
  billTo: { name: "Joe Jones", company: "Jones Bloodstock", email: "joe@example.test", line1: "1 Main Street", city: "Lehi", region: "UT", postal: "84043" },
  subtotal: 18000, discount: 1000, couponCode: "SPRING", taxRateBps: 2500, tax: 4250, total: 21250, paid: 5000, refunded: 1000, due: 16250,
  allowCard: true, allowBank: true, memo: "Thank you!\nSee you at the track.", dueOn: "2099-12-15", issuedAt: "2026-11-30T12:00:00Z", paidAt: null, voidedAt: null,
  periodStart: "2026-11-01", periodEnd: "2026-11-30", inFlight: false, createdAt: "2026-11-30T12:00:00Z", payToken: "c".repeat(64),
  lines: [
    line({ id: "l0", category: "credit", description: "Goodwill credit", quantity: 0.2, unit: -10000, amount: -2000, horseName: "Golden Gate", shareBps: 5000, serviceOn: "2026-11-02" }),
    line(),
  ],
  payments: [
    { id: "p1", invoiceId: ID, channel: "card", method: { type: "card", brand: "visa", last4: "4242" }, amount: 5000, fee: 150, refunded: 1000, status: "succeeded", createdAt: "2026-12-01T18:00:00Z" },
    { id: "p2", invoiceId: ID, channel: "card", method: { type: "card", brand: "visa", last4: "0002" }, amount: 5000, refunded: 0, status: "failed", failureMessage: "The card was declined.", createdAt: "2026-12-01T17:00:00Z" },
  ],
  ...over,
});

const PAGES = { mine: `/billing/invoices/${ID}`, stable: `/workspace/billing/invoices/${ID}`, paylink: `/pay/${"a".repeat(64)}` } as const;

type Probe = { shared: { name: string; type: string; keys: string[]; bytes: number[] }[]; prints: number; refusals: string[] };
declare global {
  interface Window {
    probe: Probe;
  }
}

async function open(page: Page, where: keyof typeof PAGES, { inv = invoice(), theme = "light", share = true }: { inv?: object; theme?: string; share?: boolean } = {}) {
  await page.addInitScript(
    ({ theme, share }) => {
      localStorage.setItem("stayblz.theme", theme);
      window.probe = { shared: [], prints: 0, refusals: [] };
      window.print = () => void window.probe.prints++;
      Object.defineProperty(navigator, "canShare", { configurable: true, value: share ? (d: ShareData) => !!d?.files?.length : undefined });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (d: ShareData) => {
          const refusal = window.probe.refusals.shift();
          if (refusal) throw new DOMException("refused", refusal);
          for (const f of d.files ?? []) window.probe.shared.push({ name: f.name, type: f.type, keys: Object.keys(d), bytes: Array.from(new Uint8Array(await f.arrayBuffer())) });
        },
      });
    },
    { theme, share },
  );
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith("/api/pay/")) return route.fulfill({ json: { invoice: inv, canPayOnline: true } });
    if (path.includes("/billing/invoices/")) return route.fulfill({ json: { invoice: inv } });
    if (path === "/api/auth/me" && where !== "paylink") return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Bishop Racing", role: "owner" }] } });
    return route.fulfill({ status: 403, json: { error: "Private" } });
  });
  await page.goto(PAGES[where]);
  await expect(page.locator(".bl-invoice")).toBeVisible();
}
const button = (page: Page) => page.getByRole("button", { name: "Print or save as PDF" });
const note = (page: Page) => page.locator(".bl-print-note");
const probe = (page: Page) => page.evaluate(() => window.probe);

async function readPdf(bytes: Uint8Array) {
  const task = getDocument({ data: bytes, verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    pages.push(content.items.map((i) => ("str" in i ? i.str : "")).join(" "));
  }
  await task.destroy();
  return pages;
}
/** Every word and number, whatever the spacing, case or minus sign. */
const words = (text: string) => text.toLowerCase().replace(/−/g, "-").split(/[\s·:]+/).filter(Boolean);

test.describe("iPhone", () => {
  test.use({ userAgent: IPHONE, viewport: { width: 390, height: 844 }, hasTouch: true });

  for (const where of ["mine", "stable", "paylink"] as const)
    test(`${where}: one tap opens the share sheet with a PDF that says everything the invoice says`, async ({ page }, info) => {
      await open(page, where);
      await button(page).click();
      await expect.poll(async () => (await probe(page)).shared.length).toBe(1);
      const { shared, prints } = await probe(page);
      expect(prints, "the print window is never asked for: it does nothing here").toBe(0);
      expect({ name: shared[0].name, type: shared[0].type, keys: shared[0].keys }).toEqual({ name: "Invoice-BR-0007.pdf", type: "application/pdf", keys: ["files"] });
      const bytes = Uint8Array.from(shared[0].bytes);
      await info.attach("invoice.pdf", { body: Buffer.from(bytes), contentType: "application/pdf" });
      const pdf = await readPdf(bytes.slice());
      expect(pdf).toHaveLength(1);

      const shown = await page.locator(".bl-invoice").evaluate((el) => {
        const copy = el.cloneNode(true) as HTMLElement;
        copy.querySelectorAll(".bl-invoice-actions, .bl-no-print, caption").forEach((n) => n.remove());
        const texts: string[] = [];
        const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) texts.push(walk.currentNode.textContent ?? "");
        // Neighbouring text nodes of one sentence belong together; blocks don't.
        return Array.from(copy.querySelectorAll("*"))
          .filter((n) => Array.from(n.childNodes).some((c) => c.nodeType === Node.TEXT_NODE && c.textContent?.trim()))
          .map((n) => Array.from(n.childNodes).filter((c) => c.nodeType === Node.TEXT_NODE).map((c) => c.textContent).join(""))
          .join(" ");
      });
      const inPdf = words(pdf[0]);
      expect(words(shown).filter((w) => !inPdf.includes(w)), "on the page but missing from the PDF").toEqual([]);
      for (const text of ["-$100.00", "-$20.00", "$200.00", "$180.00", "$42.50", "$212.50", "$162.50", "Golden Gate", "50%", "The card was declined."]) expect(pdf[0]).toContain(text);
      // The stable sees what Stayblz keeps on its screen, but may send the PDF to its client.
      await expect(page.locator(".bl-payout-break")).toHaveCount(where === "stable" ? 1 : 0);
      if (where === "stable") {
        await expect(page.locator(".bl-payout-break")).toContainText("You get");
        await expect(page.locator(".bl-payout-break")).toContainText("$38.50");
        await expect(page.locator(".bl-payout-break")).toContainText("$1.50");
        await expect(page.locator(".bl-payout-break")).toContainText("Refunds");
        await page.emulateMedia({ media: "print" });
        await expect(page.locator(".bl-payout-break")).toBeHidden();
        await page.emulateMedia({ media: "screen" });
      }
      expect(pdf[0]).not.toMatch(/Stayblz fee|You get|The barn gets|\$1\.50|\$48\.50|\$38\.50/);
    });

  // Real bills must not say "Test" once billing is live, and test ones always must: on the page, on paper and in the PDF.
  for (const where of ["mine", "stable", "paylink"] as const)
    test(`${where}: only a test bill says "Test"`, async ({ page }) => {
      const paid = { status: "paid", paidAt: "2026-12-01T18:00:00Z", due: 0 };
      const cases = [
        { test: false, says: false },
        { test: false, ...paid, says: false },
        { test: true, says: true },
        { test: true, ...paid, says: true },
        // Not told (an older server, or no setting): never pass test money off as real.
        { test: null, ...paid, says: true },
      ];
      for (const { says, ...over } of cases) {
        const name = JSON.stringify(over);
        await open(page, where, { inv: invoice(over) });
        const sheet = page.locator(".bl-invoice");
        await expect(sheet.getByText("Test", { exact: true }), name).toHaveCount(says ? 1 : 0);
        await expect(sheet.getByText("Live", { exact: true }), name).toHaveCount(0);
        await expect(sheet.getByText("No real money moved"), name).toHaveCount(says ? 1 : 0);

        await button(page).click();
        await expect.poll(async () => (await probe(page)).shared.length).toBe(1);
        const pdf = (await readPdf(Uint8Array.from((await probe(page)).shared[0].bytes))).join(" ");
        const paper = await print(page);
        expect(paper.pages.map((p) => p.length > 0), `one page, not blank: ${name}`).toEqual([true]);
        for (const text of [pdf, paper.pages[0].map((i) => i.text).join(" ")]) {
          expect(text, name).toContain("$212.50");
          if (says) expect(text, name).toContain("No real money moved");
          else expect(text, name).not.toMatch(/\bTest\b|real money/);
        }
      }
    });

  test("closing the share sheet changes nothing; the button works again", async ({ page }) => {
    await open(page, "mine");
    await page.evaluate(() => window.probe.refusals.push("AbortError"));
    await button(page).click();
    await expect(button(page)).toBeEnabled();
    await expect(note(page)).toBeEmpty();
    await button(page).click();
    await expect.poll(async () => (await probe(page)).shared.length).toBe(1);
  });

  test("tapped before the PDF is ready: says so, and the next tap opens the share sheet", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/billing/invoicePdf.ts*", async (route) => {
      await held;
      await route.continue();
    });
    await open(page, "mine");
    await page.evaluate(() => window.probe.refusals.push("NotAllowedError")); // what iPhones answer when the tap was too long ago
    await button(page).click();
    await expect(page.getByRole("button", { name: "Preparing the PDF…" })).toBeDisabled();
    release();
    await expect(note(page)).toHaveText("Your PDF is ready. Tap the button again to print or save it.");
    await button(page).click();
    await expect.poll(async () => (await probe(page)).shared.length).toBe(1);
    await expect(note(page)).toBeEmpty();
  });

  test("no share sheet: the PDF is downloaded", async ({ page }) => {
    await open(page, "paylink", { share: false, inv: invoice({ status: "paid", paidAt: "2026-12-01T18:00:00Z", due: 0 }) });
    const download = page.waitForEvent("download");
    await button(page).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("Receipt-BR-0007.pdf");
    expect((await readPdf(new Uint8Array(await readFile(await file.path()))))[0]).toContain("RECEIPT");
    await expect(note(page)).toContainText("sent to your downloads");
  });

  test("a long invoice runs over several pages with its headings; names in any script are kept", async ({ page }, info) => {
    const lines = Array.from({ length: 70 }, (_, i) => line({ id: `l${i}`, description: i === 3 ? "Very long ".repeat(19).trim() : `Charge ${i + 1}`, horseName: i === 1 ? "Żółw 李小龙" : "Golden Gate" }));
    await open(page, "mine", { inv: invoice({ lines, billTo: { name: "Łukasz Wiśniewski 🐎" }, memo: "W".repeat(1000) }) });
    await button(page).click();
    await expect.poll(async () => (await probe(page)).shared.length).toBe(1);
    const bytes = Uint8Array.from((await probe(page)).shared[0].bytes);
    await info.attach("long.pdf", { body: Buffer.from(bytes), contentType: "application/pdf" });
    const pdf = await readPdf(bytes.slice());
    expect(pdf.length).toBeGreaterThan(2);
    const all = pdf.join(" ");
    for (let i = 0; i < 70; i++) if (i !== 3) expect(words(all).filter((w) => w === String(i + 1)).length, `charge ${i + 1}`).toBeGreaterThan(0);
    for (const [i, text] of pdf.entries()) {
      expect(text).toContain(`Page ${i + 1} of ${pdf.length}`);
      if (/Charge \d/.test(text)) expect(text).toContain("DESCRIPTION");
    }
    expect(all).toContain("Amount due");
  });
});

test("inside another Android app (no print window there), the PDF is used too", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: ANDROID_APP, baseURL: "http://127.0.0.1:5178" });
  const page = await context.newPage();
  await open(page, "paylink");
  await button(page).click();
  await expect.poll(async () => (await probe(page)).shared.length).toBe(1);
  await context.close();
});

for (const where of ["mine", "stable", "paylink"] as const)
  test(`computer, ${where}: the print window opens, and only the invoice prints, dark on white in the dark theme too`, async ({ page }) => {
    await open(page, where, { theme: "dark" });
    await button(page).click();
    expect(await probe(page)).toMatchObject({ prints: 1, shared: [] });
    await page.emulateMedia({ media: "print" });
    const printed = await page.evaluate(() => {
      const root = document.querySelector(".bl-invoice")!;
      const outside = Array.from(document.querySelectorAll<HTMLElement>("body *")).filter((el) => {
        if (root.contains(el) || el.contains(root) || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
        const box = el.getBoundingClientRect();
        // The "Skip to content" link waits above the top edge until it has focus: it isn't on the paper.
        return box.width > 1 && box.height > 1 && box.bottom > 0 && box.right > 0 && !!el.innerText?.trim();
      });
      const light = Array.from(root.querySelectorAll<HTMLElement>("*")).filter((el) => {
        if (!el.checkVisibility() || !el.innerText?.trim()) return false;
        const [r, g, b] = getComputedStyle(el).color.match(/[\d.]+/g)!.map(Number);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b > 130;
      });
      return { outside: outside.map((el) => el.innerText.slice(0, 40)), light: light.map((el) => `${el.className}: ${el.innerText.slice(0, 30)} ${getComputedStyle(el).color}`), paper: getComputedStyle(root).backgroundColor };
    });
    expect(printed.outside, "printed besides the invoice").toEqual([]);
    expect(printed.light, "too light to read on paper").toEqual([]);
    expect(printed.paper).toBe("rgb(255, 255, 255)");
    await expect(page.locator(".bl-invoice")).toContainText("Thank you!");
  });

/** What lands on paper: the pages' text, and where each piece sits (distance from the bottom of its page). */
async function print(page: Page) {
  const bytes = new Uint8Array(await page.pdf({ format: "Letter", printBackground: true, margin: { top: "0.4in", bottom: "0.4in", left: "0.4in", right: "0.4in" } }));
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  const pages: { text: string; y: number }[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    pages.push(content.items.flatMap((i) => ("str" in i && i.str.trim() ? [{ text: i.str, y: i.transform[5] as number }] : [])));
  }
  await task.destroy();
  return { bytes, pages };
}

for (const where of ["mine", "stable", "paylink"] as const)
  test(`computer, ${where}: on paper there are no blank pages, and the totals sit below the last line`, async ({ page }, info) => {
    await open(page, where, { theme: "dark" });
    await page.emulateMedia({ media: "print" });
    expect(await page.evaluate(() => document.querySelector(".bl-invoice")!.getAnimations({ subtree: true }).length), "printed while fading in, the sheet is empty").toBe(0);
    const short = await print(page);
    await info.attach("short.pdf", { body: Buffer.from(short.bytes), contentType: "application/pdf" });
    expect(short.pages.map((p) => p.length > 0), "one page, with the invoice on it").toEqual([true]);
    const paper = short.pages[0].map((i) => i.text).join(" ");
    expect(paper).toContain("$162.50");
    expect(paper, "what Stayblz keeps is for the stable's screen only").not.toMatch(/Stayblz fee|You get|The barn gets|\$1\.50|\$48\.50|\$38\.50/);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), "a dark scheme prints dark paper edges").toContain("light");

    const lines = Array.from({ length: 34 }, (_, i) => line({ id: `l${i}`, description: `Charge ${i + 1}` }));
    const again = await page.context().newPage();
    await open(again, where, { theme: "dark", inv: invoice({ lines }) });
    const long = await print(again);
    await info.attach("long.pdf", { body: Buffer.from(long.bytes), contentType: "application/pdf" });
    expect(long.pages.length).toBeGreaterThan(1);
    expect(long.pages.every((p) => p.length > 1), "no blank pages, and no page with only the test note").toBe(true);
    const all = long.pages.flat().map((i) => i.text).join(" ");
    for (let i = 1; i <= 34; i++) expect(all).toContain(`Charge ${i}`);
    const withTotals = long.pages.find((p) => p.some((i) => i.text.includes("Subtotal")))!;
    const subtotal = withTotals.find((i) => i.text.includes("Subtotal"))!.y;
    const rows = withTotals.filter((i) => /^Training/.test(i.text)).map((i) => i.y);
    for (const y of rows) expect(y, "a line printed under or beside the totals").toBeGreaterThan(subtotal + 8);
  });
