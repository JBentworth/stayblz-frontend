import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// SB-090: Race Detail → Predictions on a phone. The old 5-column table let every cell break anywhere, so at ~390px
// RANK stacked letter by letter, horse names split mid-word and "22%" dropped its % onto a second line.
const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const NAMES = ["Shane's The Brains", "Cuban Flame", "Hawaiian Moon", "Bailarina", "Pastelist", "I'll Be Your Baby", "Runyo"];
const WIN = [0.22, 0.16, 0.15, 0.12, 0.09, 0.088, 0.086];
const PLACE = [0.59, 0.46, 0.44, 0.38, 0.29, 0.28, 0.28];
const POSTS = [6, 4, 8, 7, 1, 5, 2];

function raceDetail(date: string) {
  const runner = (name: string, i: number) => ({
    number: POSTS[i], name, jockey: "Jockey " + (i + 1), trainer: "Trainer " + (i + 1), weight: 120, claim: null, barrier: POSTS[i],
    age: 4, sex: "Filly", sire: null, dam: null, careerPrizeMoney: null, form: "321", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [],
  });
  return {
    form: {
      date, track: "Santa Anita Park", raceNumber: 1, raceName: "Santa Anita Fillies & Mares", distance: "6f", condition: "Fast", weather: "Clear",
      raceClass: "Fillies & Mares", abandoned: false, startTime: `${date}T21:00:00Z`, timezone: "America/Los_Angeles", prizeMoney: "76000", purse_usd: 76000,
      numberOfRunners: NAMES.length, runners: NAMES.map(runner),
    },
    predictions: {
      confidence: "medium", modelVersion: "2026-12-25", predictedAt: `${date}T10:07:00Z`,
      runners: NAMES.map((name, i) => ({ number: POSTS[i], name, winProb: WIN[i], placeProb: PLACE[i], rank: i + 1 })),
    },
    results: null,
  };
}

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (!path.startsWith("/api/stayblz-data/formfav")) return route.fulfill({ status: 403, json: { error: "Private workspace" } });
    const date = url.searchParams.get("date") ?? today();
    if (path.endsWith("/status")) return route.fulfill({ json: { enabled: true } });
    if (path.endsWith("/meetings")) {
      const from = url.searchParams.get("from") ?? date;
      return route.fulfill({
        json: {
          from, to: url.searchParams.get("to") ?? from, partial: false,
          meetings: [{
            date: from, raceCode: "gallops", timezone: "America/Los_Angeles", track: "Santa Anita Park", slug: "santa-anita-park", country: "us", abandoned: false,
            races: [{ number: 1, name: "Santa Anita Fillies & Mares", distance: "6f", raceClass: "Fillies & Mares", abandoned: false, startTime: `${from}T21:00:00Z`, timezone: "America/Los_Angeles", runners: NAMES.length }],
          }],
        },
      });
    }
    if (path.endsWith("/race")) return route.fulfill({ json: raceDetail(date) });
    return route.fulfill({ status: 404, json: { error: "Not found." } });
  });
}

async function openPredictions(page: Page) {
  await mock(page);
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Santa Anita/ }).first().click();
  await page.getByRole("button", { name: /R1 Santa Anita/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Santa Anita Fillies & Mares" })).toBeVisible();
  await dialog.getByRole("button", { name: "Predictions" }).click();
  await expect(dialog.getByText("Stayblz model", { exact: false })).toBeVisible();
  return dialog;
}

/** Lines a text node occupies (more than one means it wrapped). */
async function textLines(locator: ReturnType<Page["locator"]>) {
  return locator.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const tops = new Set<number>();
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of Array.from(range.getClientRects())) if (r.width > 0) tops.add(Math.round(r.top));
    }
    return tops.size;
  });
}

const SIZES = [
  { width: 390, height: 844, mobile: true },
  { width: 500, height: 844, mobile: true },
  { width: 1280, height: 800, mobile: false },
];

for (const size of SIZES) {
  test(`SB-090 Predictions stays readable at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    const dialog = await openPredictions(page);
    const root = dialog.locator(".sd-pred");
    await expect(root).toBeVisible();

    // No horizontal overflow anywhere in the sheet or the page.
    const overflow = await dialog.evaluate((el) => {
      const body = el.querySelector<HTMLElement>(".sd-modal-body") ?? (el as HTMLElement);
      const pred = el.querySelector<HTMLElement>(".sd-pred")!;
      return {
        dialog: el.scrollWidth - el.clientWidth,
        body: body.scrollWidth - body.clientWidth,
        pred: pred.scrollWidth - pred.clientWidth,
        doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    for (const [k, v] of Object.entries(overflow)) expect(v, `${k} horizontal overflow`).toBeLessThanOrEqual(0);

    const cards = root.locator(".sd-pred-cards");
    const table = root.locator(".sd-pred-table");
    if (size.mobile) {
      await expect(cards).toBeVisible();
      await expect(table).toBeHidden();
      await expect(cards.locator(".sd-pred-card")).toHaveCount(NAMES.length);
    } else {
      await expect(table).toBeVisible();
      await expect(cards).toBeHidden();
      // Headers never stack letter by letter.
      for (const h of ["Rank", "#", "Runner", "Win", "Place"]) {
        const th = table.getByRole("columnheader", { name: h, exact: true });
        expect(await textLines(th), `header ${h} lines`).toBe(1);
        const box = await th.boundingBox();
        expect(box!.width, `header ${h} width`).toBeGreaterThan(box!.height);
      }
    }

    const scope = size.mobile ? cards : table;
    // Every runner name is shown, and single-word / apostrophe names stay on one line.
    for (const name of NAMES) {
      const el = scope.getByRole("button", { name, exact: true }).or(scope.getByText(name, { exact: true })).first();
      await expect(el).toBeVisible();
      const css = await el.evaluate((e) => {
        const s = getComputedStyle(e);
        return { wordBreak: s.wordBreak, overflowWrap: s.overflowWrap };
      });
      expect(css.wordBreak).not.toBe("break-all");
      expect(css.overflowWrap).not.toBe("anywhere");
      if (!name.includes(" ")) expect(await textLines(el), `${name} lines`).toBe(1);
      // Multi-word names wrap only between words: each rendered line is made of whole words.
      const words = await el.evaluate((e) => {
        const out: string[] = [];
        const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          const t = node.textContent ?? "";
          for (const m of t.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, m.index!);
            range.setEnd(node, m.index! + m[0].length);
            out.push(`${m[0]}:${range.getClientRects().length}`);
          }
        }
        return out;
      });
      for (const w of words) expect(w.endsWith(":1"), `word split across lines: ${w} in ${name}`).toBe(true);
    }

    // Percentages stay on one line ("22%", "9.0%", "8.8%").
    const bars = scope.locator(".sd-ff-bar");
    await expect(bars).toHaveCount(NAMES.length * 2);
    const pcts = await bars.allInnerTexts();
    expect(pcts.map((t) => t.trim())).toContain("9.0%");
    for (let i = 0; i < (await bars.count()); i++) {
      const bar = bars.nth(i);
      expect(await textLines(bar), `percentage ${pcts[i]} lines`).toBe(1);
    }
    if (size.mobile) {
      for (const rank of await cards.locator(".sd-pred-rank").all()) expect(await textLines(rank)).toBe(1);
      // Win and Place sit side by side on the second row of each card.
      const first = cards.locator(".sd-pred-card").first().locator(".sd-pred-prob");
      const a = await first.nth(0).boundingBox();
      const b = await first.nth(1).boundingBox();
      expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
      expect(b!.x).toBeGreaterThan(a!.x + a!.width - 1);
    } else {
      for (const rank of await table.locator("td.sd-pred-rank").all()) expect(await textLines(rank)).toBe(1);
    }

    mkdirSync("/workspace/sb090-shots", { recursive: true });
    await dialog.screenshot({ path: `/workspace/sb090-shots/sb090-predictions-${size.width}.png` });
  });
}
