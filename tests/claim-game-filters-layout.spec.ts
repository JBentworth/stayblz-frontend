/**
 * Claim Game hard filters, near misses, active-rule chips, and phone layout.
 * Fixture horses only — not production data.
 */
import { expect, test, type Page } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

function horse(partial: Record<string, unknown>) {
  return {
    track: "Belmont Park",
    raceNumber: 5,
    raceDate: "2026-12-20",
    postTimeLocal: "1:40 PM",
    postTimeZone: "MT",
    salesChecked: true,
    vetChecked: true,
    valueScore: 50,
    claimingLabel: "CLAIM FOR $20,000",
    sire: "Sample Sire",
    dam: "Sample Dam",
    damSire: "Sample Damsire",
    whySummary: "the dam has a black-type record. a past auction sale was $0.",
    salePriceUsd: 0,
    ...partial,
  };
}

const exact = [
  horse({ id: "exact-1", horseName: "Exact Prospect", sex: "colt", age: 3, claimingPrice: 20000, ownBlackType: true, recordLine: "4 sts: 1-1-0", valueScore: 120, matchType: "exact" }),
  horse({ id: "exact-2", horseName: "Exact Filly", sex: "filly", age: 4, claimingPrice: 18000, ownBlackType: true, recordLine: "7 sts: 2-1-1", valueScore: 110, matchType: "exact" }),
  horse({ id: "exact-3", horseName: "Exact Colt Two", sex: "colt", age: 3, claimingPrice: 22000, ownBlackType: true, recordLine: "5 sts: 1-0-1", valueScore: 100, matchType: "exact" }),
];

const near = [
  horse({ id: "gelding-1", horseName: "Near Gelding", sex: "gelding", isGelding: true, age: 5, claimingPrice: 20000, ownBlackType: true, recordLine: "6 sts: 2-1-0", valueScore: 130, matchType: "closest", missedRules: ["Gelding"] }),
  horse({ id: "starts-1", horseName: "Busy Starter", sex: "colt", age: 5, claimingPrice: 20000, ownBlackType: true, recordLine: "14 sts: 4-3-2", valueScore: 88, matchType: "closest", missedRules: ["14 starts (limit 10)"] }),
];

const mixedOld = [...exact, ...near];

async function install(
  page: Page,
  mode: "v205" | "legacy-mixed" | "legacy-generated" | "zero",
) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(
      "stayblz.claimGame.scoutRules",
      JSON.stringify({ sexes: ["horse_colt", "mare_filly"], blackType: "own_only", maxStarts: 10, maxClaimTag: null, maxAge: null }),
    );
  });
  let savedRules = {
    allowedSexes: ["colt_horse", "filly_mare"],
    blackType: "own_only",
    maxStarts: 10 as number | null,
    maxClaimPrice: null as number | null,
    maxAge: null as number | null,
  };
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({
        json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false },
      });
    }
    if (path === "/api/claim-game/preferences") {
      if (method === "PUT") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        savedRules = {
          allowedSexes: Array.isArray(body.allowedSexes) ? (body.allowedSexes as string[]) : savedRules.allowedSexes,
          blackType: typeof body.blackType === "string" ? body.blackType : savedRules.blackType,
          maxStarts: typeof body.maxStarts === "number" ? body.maxStarts : body.maxStarts === null ? null : savedRules.maxStarts,
          maxClaimPrice: typeof body.maxClaimPrice === "number" ? body.maxClaimPrice : body.maxClaimPrice === null ? null : savedRules.maxClaimPrice,
          maxAge: typeof body.maxAge === "number" ? body.maxAge : body.maxAge === null ? null : savedRules.maxAge,
        };
      }
      return route.fulfill({ json: { rules: savedRules } });
    }
    if (path === "/api/claim-game/picks") {
      if (mode === "legacy-mixed") {
        return route.fulfill({
          json: {
            generatedAt: "2026-12-21T15:04:00.000Z",
            picks: mixedOld,
          },
        });
      }
      if (mode === "legacy-generated") {
        return route.fulfill({
          json: {
            generatedAt: "2026-12-21T15:04:00.000Z",
            picks: exact,
          },
        });
      }
      if (mode === "zero") {
        return route.fulfill({
          json: {
            updatedAt: "2026-12-21T15:04:00.000Z",
            generatedAt: "2026-12-21T15:04:00.000Z",
            exactMatchCount: 0,
            picks: [],
            nearMisses: near,
          },
        });
      }
      return route.fulfill({
        json: {
          updatedAt: "2026-12-21T15:04:00.000Z",
          generatedAt: "2026-12-21T15:04:00.000Z",
          exactMatchCount: exact.length,
          picks: exact,
          nearMisses: near,
        },
      });
    }
    if (path === "/api/claim-game/board") return route.fulfill({ json: { tiers: [{ label: "Claiming entries", entries: mixedOld }], totalEntries: mixedOld.length } });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
}

async function saveShot(page: Page, file: string) {
  const dest = test.info().outputPath(file);
  await page.screenshot({ path: dest, fullPage: false });
  const artifacts = "/opt/cursor/artifacts";
  await mkdir(artifacts, { recursive: true }).catch(() => undefined);
  await copyFile(dest, `${artifacts}/${file}`).catch(() => undefined);
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function askHits(page: Page) {
  return page.evaluate(() => {
    const ask = document.querySelector(".ai-ask")?.getBoundingClientRect();
    if (!ask) return ["missing Ask Stayblz AI"];
    const hits: string[] = [];
    const overlaps = (box: DOMRect) =>
      box.width > 0 &&
      box.height > 0 &&
      box.bottom > 0 &&
      box.top < window.innerHeight &&
      !(box.right <= ask.left || box.left >= ask.right || box.bottom <= ask.top || box.top >= ask.bottom);
    const roots = [document.querySelector(".cg-page"), document.querySelector(".gx-footer")].filter((node): node is Element => !!node);
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const text = node.textContent?.replace(/\s+/g, " ").trim();
        if (!text || node.parentElement?.closest(".ai-ask")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (overlaps(rect)) hits.push(text.slice(0, 48));
        }
      }
      for (const control of root.querySelectorAll("button, a, input, select, textarea")) {
        if (control.closest(".ai-ask")) continue;
        const box = control.getBoundingClientRect();
        if (overlaps(box)) {
          hits.push((control.getAttribute("aria-label") || control.textContent || control.className || control.tagName).replace(/\s+/g, " ").trim().slice(0, 48));
        }
      }
    }
    return [...new Set(hits)];
  });
}

test("backend #205 hard-filters exact matches and keeps near misses collapsed", async ({ page }) => {
  await install(page, "v205");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.locator(".cg-updated")).toContainText("Updated");
  await expect(page.locator(".cg-match-count")).toHaveText("3 match your rules");
  await expect(page.locator(".cg-rule-chip")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Remove No geldings" })).toBeVisible();
  for (const chip of await page.locator(".cg-rule-chip").all()) {
    const chipBox = await chip.boundingBox();
    expect(Math.round(chipBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
    expect(Math.round(chipBox?.width ?? 0)).toBeGreaterThanOrEqual(44);
  }
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(3);
  await expect(page.getByText("Exact Prospect")).toBeVisible();
  await expect(page.getByText("Near Gelding")).toHaveCount(0);
  await expect(page.getByText("Busy Starter")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show 2 near misses" })).toBeVisible();
  await expect(page.getByText(/Closest match ·/)).toHaveCount(0);
  await expect(page.locator(".cg-why-copy").first()).toContainText("The dam has a black-type record.");
  await expect(page.locator(".cg-page")).not.toContainText("$0");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  const pad = await page.locator(".cg-page").evaluate((node) => getComputedStyle(node).paddingRight);
  expect(pad).toBe("0px");
  await saveShot(page, "claim-game-filters-390.png");

  await page.getByRole("button", { name: "Show 2 near misses" }).click();
  await expect(page.getByText("Near Gelding")).toBeVisible();
  await expect(page.getByText("Busy Starter")).toBeVisible();
  await expect(page.getByText(/Closest match ·/).first()).toBeVisible();
  await page.getByRole("button", { name: "Hide 2 near misses" }).click();

  await page.getByRole("button", { name: "Remove No geldings" }).click();
  await expect(page.getByRole("button", { name: "Remove No geldings" })).toHaveCount(0);
  await expect(page.locator(".cg-rule-chip")).toHaveCount(2);
});

test("an older mixed picks payload still hard-filters and reads generatedAt", async ({ page }) => {
  await install(page, "legacy-mixed");
  await page.goto("/claim-game");
  await expect(page.locator(".cg-updated")).toContainText("Updated");
  await expect(page.locator(".cg-match-count")).toHaveText("3 match your rules");
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(3);
  await expect(page.getByText("Near Gelding")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Show \d+ near misses/ })).toBeVisible();
});

test("zero exact matches offers Reset rules", async ({ page }) => {
  await install(page, "zero");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.locator(".cg-match-count")).toHaveText("0 match your rules");
  await expect(page.getByRole("heading", { name: "0 match your rules" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset rules" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Closest picks (outside your Scout Rules)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hide 2 near misses" })).toBeVisible();
  await page.locator(".cg-match-count").scrollIntoViewIfNeeded();
  await saveShot(page, "claim-game-filters-zero-390.png");
});

test("Claim Game layout fits phone, tablet, and desktop and keeps Ask clear while scrolling", async ({ page }) => {
  await install(page, "v205");
  for (const width of [390, 768, 1440] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 });
    await page.goto("/claim-game");
    await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
    await expect(page.locator(".cg-pick").first()).toBeVisible();
    expect(await overflow(page), `no horizontal overflow at ${width}`).toBeLessThanOrEqual(1);

    const sex = page.locator(".cg-pick-sex").first();
    const age = page.locator(".cg-pick-age").first();
    await expect(sex).toBeVisible();
    await expect(age).toBeVisible();
    const sexBox = await sex.boundingBox();
    const ageBox = await age.boundingBox();
    expect(sexBox?.height ?? 99).toBeLessThan(32);
    expect(ageBox?.height ?? 99).toBeLessThan(32);
    const ageText = await age.innerText();
    expect(ageText.startsWith("·")).toBeFalsy();
    const metaText = await page.locator(".cg-pick-meta").first().innerText();
    expect(metaText).not.toMatch(/^\s*·/);

    if (width === 390 || width === 768) {
      await expect(page.locator(".ai-ask")).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(await askHits(page), `Ask clear at the top, ${width}`).toEqual([]);
      const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      for (let y = 0; y <= maxScroll; y += 90) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        expect(await askHits(page), `Ask clear at scroll ${y}, ${width}`).toEqual([]);
      }
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(page.locator(".gx-footer")).toBeVisible();
      expect(await askHits(page), `footer and cards clear of Ask at the bottom, ${width}`).toEqual([]);
    }

    if (width === 390) {
      await page.locator(".cg-active-rules").scrollIntoViewIfNeeded();
      await saveShot(page, "claim-game-filters-390-default.png");
      await page.locator(".cg-pick").first().scrollIntoViewIfNeeded();
      await saveShot(page, "claim-game-filters-390-scrolled.png");
    }
    if (width === 768) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await saveShot(page, "claim-game-filters-768.png");
    }
    if (width === 1440) await saveShot(page, "claim-game-filters-1440.png");
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.locator(".cg-match-count")).toHaveText("3 match your rules");
  await page.locator(".cg-active-rules").scrollIntoViewIfNeeded();
  await saveShot(page, "claim-game-filters-390-filtered.png");
  await page.getByRole("button", { name: "Show 2 near misses" }).click();
  await expect(page.getByText("Near Gelding")).toBeVisible();
  await page.getByText("Near Gelding").scrollIntoViewIfNeeded();
  const geldingMeta = page.locator(".cg-pick", { hasText: "Near Gelding" }).locator(".cg-pick-meta");
  await expect(geldingMeta).toContainText("Gelding");
  await expect(geldingMeta).toContainText("5yo • Gelding");
  await expect(geldingMeta).not.toContainText("GELDING — NO BREEDING FUTURE");
  await saveShot(page, "claim-game-filters-390-gelding.png");
});
