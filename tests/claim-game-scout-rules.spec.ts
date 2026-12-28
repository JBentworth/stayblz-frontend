/**
 * Scout Rules on Claim Game weekly picks. Fixture horses only — not production data.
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
    ...partial,
  };
}

const picks = [
  horse({ id: "exact-1", horseName: "Exact Prospect", sex: "colt", age: 3, claimingPrice: 20000, ownBlackType: true, recordLine: "4 sts: 1-1-0", valueScore: 120, standout: true }),
  horse({ id: "exact-2", horseName: "Exact Filly", sex: "filly", age: 4, claimingPrice: 18000, ownBlackType: true, recordLine: "7 sts: 2-1-1", valueScore: 110 }),
  horse({ id: "exact-3", horseName: "Exact Colt Two", sex: "colt", age: 3, claimingPrice: 22000, ownBlackType: true, recordLine: "5 sts: 1-0-1", valueScore: 100 }),
  horse({ id: "exact-4", horseName: "Exact Mare", sex: "mare", age: 5, claimingPrice: 24000, ownBlackType: true, recordLine: "9 sts: 3-2-1", valueScore: 95 }),
  horse({ id: "gelding-1", horseName: "Near Gelding", sex: "gelding", isGelding: true, age: 4, claimingPrice: 20000, ownBlackType: true, recordLine: "6 sts: 2-1-0", valueScore: 130 }),
  horse({ id: "starts-1", horseName: "Busy Starter", sex: "colt", age: 5, claimingPrice: 20000, ownBlackType: true, recordLine: "14 sts: 4-3-2", valueScore: 88 }),
  horse({ id: "tag-1", horseName: "High Tag", sex: "colt", age: 4, claimingPrice: 55000, ownBlackType: true, recordLine: "8 sts: 2-2-1", valueScore: 85 }),
  horse({ id: "age-1", horseName: "Older Horse", sex: "horse", age: 9, claimingPrice: 20000, ownBlackType: true, recordLine: "10 sts: 3-1-2", valueScore: 70 }),
  horse({ id: "no-bt", horseName: "No Black Type", sex: "colt", age: 3, claimingPrice: 15000, ownBlackType: false, damBlackType: false, recordLine: "3 sts: 0-1-0", valueScore: 60 }),
  horse({ id: "dam-bt", horseName: "Dam Black Only", sex: "filly", age: 3, claimingPrice: 16000, ownBlackType: false, damBlackType: true, recordLine: "5 sts: 1-0-0", valueScore: 75 }),
];

const board = {
  standouts: picks.slice(0, 2),
  tiers: [{ label: "Claiming entries", entries: picks }],
  totalEntries: picks.length,
};

const BACKEND_SEXES = ["colt_horse", "filly_mare", "gelding"] as const;

const DEFAULT_BACKEND_RULES = {
  allowedSexes: [...BACKEND_SEXES],
  blackType: "any",
  maxStarts: null as number | null,
  maxAge: null as number | null,
  minClaimPrice: null as number | null,
  maxClaimPrice: null as number | null,
  minPicks: 10,
};

/** Store only the fields and sex tokens the live preferences route reads. */
function saveLikeBackend(body: Record<string, unknown> | null) {
  const allowedRaw = body?.allowedSexes ?? body?.allowed_sexes;
  let allowedSexes = [...DEFAULT_BACKEND_RULES.allowedSexes];
  if (allowedRaw !== undefined) {
    if (!Array.isArray(allowedRaw)) return null;
    const next = [...new Set(allowedRaw.filter((item) => BACKEND_SEXES.includes(item as (typeof BACKEND_SEXES)[number])))];
    if (!next.length) return null;
    allowedSexes = BACKEND_SEXES.filter((sex) => next.includes(sex));
  }
  const blackType = typeof body?.blackType === "string" ? body.blackType : DEFAULT_BACKEND_RULES.blackType;
  return {
    allowedSexes,
    blackType,
    maxStarts: typeof body?.maxStarts === "number" ? body.maxStarts : null,
    maxAge: typeof body?.maxAge === "number" ? body.maxAge : null,
    minClaimPrice: null,
    maxClaimPrice: typeof body?.maxClaimPrice === "number" ? body.maxClaimPrice : null,
    minPicks: 10,
  };
}

async function install(page: Page) {
  const preferencePuts: unknown[] = [];
  const pickQueries: string[] = [];
  let savedRules = { ...DEFAULT_BACKEND_RULES, allowedSexes: [...DEFAULT_BACKEND_RULES.allowedSexes] };
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.removeItem("stayblz.claimGame.scoutRules");
  });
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
        json: {
          available: true,
          hasAccess: true,
          hasConsent: true,
          hasPaymentMethod: true,
          complimentary: false,
          priceCents: 9900,
          priceFormatted: "$99",
          interval: "month",
        },
      });
    }
    if (path === "/api/claim-game/preferences") {
      if (method === "PUT") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        preferencePuts.push(body);
        const next = saveLikeBackend(body);
        if (!next) return route.fulfill({ status: 400, json: { error: "Check the scout rule values and try again.", code: "rules_invalid" } });
        savedRules = next;
        return route.fulfill({ json: { rules: savedRules, defaults: DEFAULT_BACKEND_RULES, saved: true } });
      }
      return route.fulfill({ json: { rules: savedRules, defaults: DEFAULT_BACKEND_RULES } });
    }
    if (path === "/api/claim-game/picks") {
      pickQueries.push(url.search);
      return route.fulfill({ status: 404, json: { error: "Not found" } });
    }
    if (path === "/api/claim-game/board") return route.fulfill({ json: board });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
  return { preferencePuts, pickQueries };
}

async function fits(page: Page) {
  const box = await page.evaluate(() => {
    const doc = document.documentElement;
    const small: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(".cg-page button, .cg-page a")) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.width < 43.5 || rect.height < 43.5) {
        small.push(`${el.innerText.replace(/\s+/g, " ").trim().slice(0, 40)} ${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`);
      }
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, small };
  });
  expect(box.overflow, box.small.join("\n")).toBeLessThanOrEqual(1);
  expect(box.small, box.small.join("\n")).toEqual([]);
}

async function saveShot(page: Page, file: string, fullPage = true) {
  const dest = test.info().outputPath(file);
  if (fullPage) {
    const size = page.viewportSize() ?? { width: 390, height: 844 };
    const last = page.locator(".cg-pick").last();
    if (await last.count()) await last.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.evaluate(() => window.scrollTo(0, 0));
    const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: size.width, height: Math.max(size.height, scrollHeight) });
    await expect(page.locator(".cg-pick").last()).toBeVisible();
    await page.screenshot({ path: dest, fullPage: false });
    await page.setViewportSize(size);
  } else {
    await page.screenshot({ path: dest, fullPage: false });
  }
  const artifacts = "/opt/cursor/artifacts";
  await mkdir(artifacts, { recursive: true }).catch(() => undefined);
  await copyFile(dest, `${artifacts}/${file}`).catch(() => undefined);
}

test("scout rules bar expands, applies breeding preset, and keeps near misses collapsed", async ({ page }) => {
  const api = await install(page);
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Scout Rules" })).toBeVisible();
  await expect(page.getByText("All horses · tap to customize")).toBeVisible();
  await expect(page.getByText("Quick Presets")).toHaveCount(0);

  await page.getByRole("button", { name: "Scout Rules" }).click();
  await expect(page.getByText("Quick Presets")).toBeVisible();
  await expect(page.getByRole("button", { name: "Breeding Prospects (No Geldings)" })).toBeVisible();
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await fits(page);
  await saveShot(page, "claim-game-scout-rules-expanded-390.png");

  await page.setViewportSize({ width: 1440, height: 900 });
  await fits(page);
  await saveShot(page, "claim-game-scout-rules-expanded-1440.png");

  await page.getByRole("button", { name: "Breeding Prospects (No Geldings)" }).click();
  await page.getByRole("button", { name: "Own Black-Type Only" }).click();
  await page.getByRole("button", { name: "≤ 10", exact: true }).click();
  await page.getByRole("button", { name: "Apply rules" }).click();

  await expect.poll(() => api.preferencePuts.length).toBeGreaterThan(0);
  const saved = api.preferencePuts.at(-1) as { allowedSexes?: string[]; sexes?: string[]; maxClaimPrice?: number | null };
  expect(saved.allowedSexes).toEqual(["colt_horse", "filly_mare"]);
  await expect(page.getByText("Quick Presets")).toHaveCount(0);
  await expect(page.locator(".cg-scout-chips")).toContainText("No geldings");
  await expect(page.locator(".cg-scout-chips")).toContainText("Own black-type");
  await expect(page.locator(".cg-scout-chips li")).toHaveText(["No geldings", "Own black-type", "≤ 10 starts"]);
  await expect(page.locator(".cg-match-count")).toHaveText(/\d+ match your rules/);
  await expect(page.locator(".cg-rule-chip")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Reset", exact: true })).toBeVisible();
  await expect(page.locator(".cg-scout-hint")).toContainText(/Relaxing '/);
  await expect(page.locator(".cg-scout-hint")).not.toContainText(/closest match/);
  await expect(page.getByRole("button", { name: "Adjust rules" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Loosen / })).toBeVisible();
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(6);
  await expect(page.getByText(/Closest match ·/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Show \d+ near misses/ })).toBeVisible();
  await expect(page.getByText("Near Gelding")).toHaveCount(0);
  await expect(page.getByText("Busy Starter")).toHaveCount(0);
  await page.getByRole("button", { name: /Show \d+ near misses/ }).click();
  await expect(page.getByText(/Closest match ·/).first()).toBeVisible();
  await expect(page.getByText("Busy Starter")).toBeVisible();
  await expect(page.getByText("Near Gelding")).toBeVisible();

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await fits(page);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await saveShot(page, "claim-game-scout-rules-active-390.png");
  await page.setViewportSize({ width: 1440, height: 900 });
  await saveShot(page, "claim-game-scout-rules-active-1440.png");

  await page.getByRole("switch", { name: "Dark mode" }).click();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await fits(page);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await saveShot(page, "claim-game-scout-rules-active-390-dark.png");
  await page.setViewportSize({ width: 1440, height: 900 });
  await saveShot(page, "claim-game-scout-rules-active-1440-dark.png");
});

test("saved Horses & Colts plus Mares & Fillies survive reload against the backend rules shape", async ({ page }) => {
  test.setTimeout(60_000);
  const api = await install(page);
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.getByText("All horses · tap to customize")).toBeVisible();

  await page.getByRole("button", { name: "Scout Rules" }).click();
  await page.getByRole("button", { name: "Geldings", exact: true }).click();
  await expect(page.getByRole("button", { name: "Horses & Colts" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Mares & Fillies" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Geldings", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Apply rules" }).click();

  await expect.poll(() => api.preferencePuts.length).toBeGreaterThan(0);
  const saved = api.preferencePuts.at(-1) as { allowedSexes?: string[] };
  expect(saved.allowedSexes).toEqual(["colt_horse", "filly_mare"]);
  await expect(page.locator(".cg-scout-chips li")).toHaveText(["No geldings"]);
  await expect.poll(() => api.pickQueries.some((query) => query.includes("allowedSexes=colt_horse"))).toBe(true);
  await expect(page.getByText("Near Gelding")).toHaveCount(0);
  await expect(page.getByText(/Closest match · Gelding/)).toHaveCount(0);
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(9);
  await expect(page.getByText("Dam Black Only")).toBeVisible();
  await expect(page.getByText("Older Horse")).toBeVisible();
  await expect(page.getByText("No Black Type")).toBeVisible();
  await expect(page.locator(".cg-match-count")).toHaveText("9 match your rules");

  await page.getByRole("button", { name: "Scout Rules" }).click();
  await expect(page.getByRole("button", { name: "Horses & Colts" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Mares & Fillies" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Geldings", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("group", { name: "Sex / Breeding" }).scrollIntoViewIfNeeded();
  await fits(page);
  await saveShot(page, "claim-game-scout-rules-open-selected-390.png", false);
  await page.getByRole("button", { name: "Scout Rules" }).click();

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 768 ? 2800 : 2400 });
    await fits(page);
    if (width === 768) {
      const sex = await page.locator(".cg-pick-sex").first().boundingBox();
      const age = await page.locator(".cg-pick-age").first().boundingBox();
      expect(sex?.height ?? 99).toBeLessThan(28);
      expect(age?.height ?? 99).toBeLessThan(28);
      expect(Math.abs((sex?.y ?? 0) - (age?.y ?? 99))).toBeLessThan(4);
      const time = page.locator(".cg-upcoming-rows li").filter({ hasText: "1:40 PM MT" }).first();
      const timeBox = await time.boundingBox();
      expect(timeBox?.height ?? 99).toBeLessThan(28);
    }
    await saveShot(page, `claim-game-scout-rules-horses-mares-applied-${width}.png`);
  }

  await page.reload();
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.locator(".cg-scout-chips")).toContainText("No geldings");
  await expect(page.getByText("Near Gelding")).toHaveCount(0);
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(9);
  await expect(page.getByText("Dam Black Only")).toBeVisible();
  await expect(page.getByText("Older Horse")).toBeVisible();
  await expect(page.getByText("No Black Type")).toBeVisible();
  await expect(page.getByText("All horses · tap to customize")).toHaveCount(0);
  await page.getByRole("button", { name: "Scout Rules" }).click();
  await expect(page.getByRole("button", { name: "Horses & Colts" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Mares & Fillies" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Geldings", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Scout Rules" }).click();

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 768 ? 2800 : 2400 });
    await fits(page);
    await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(9);
    await saveShot(page, `claim-game-scout-rules-horses-mares-reload-${width}.png`);
  }

  await page.getByRole("button", { name: "Scout Rules" }).click();
  await page.getByRole("region", { name: "My Scout Rules" }).getByRole("button", { name: "Reset" }).click();
  await expect(page.getByText("All horses · tap to customize")).toBeVisible();
  await page.getByRole("button", { name: "Scout Rules" }).click();
  await page.getByRole("button", { name: "Breeding Prospects (No Geldings)" }).click();
  await page.getByRole("button", { name: "Apply rules" }).click();
  await expect(page.locator(".cg-scout-chips li")).toHaveText(["No geldings"]);
  await expect.poll(() => (api.preferencePuts.at(-1) as { allowedSexes?: string[] }).allowedSexes).toEqual(["colt_horse", "filly_mare"]);

  await page.reload();
  await expect(page.locator(".cg-scout-chips")).toContainText("No geldings");
  await expect(page.getByText("Near Gelding")).toHaveCount(0);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 768 ? 2800 : 2400 });
    await fits(page);
    await saveShot(page, `claim-game-scout-rules-no-geldings-preset-${width}.png`);
  }
});

test("localStorage restores old and new scout rule shapes when preferences are missing", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({
        json: {
          available: true,
          hasAccess: true,
          hasConsent: true,
          hasPaymentMethod: true,
          complimentary: false,
          priceCents: 9900,
          priceFormatted: "$99",
          interval: "month",
        },
      });
    }
    if (path === "/api/claim-game/preferences") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/picks") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/board") return route.fulfill({ json: board });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });

  await page.goto("/claim-game");
  await page.evaluate(() => {
    localStorage.setItem(
      "stayblz.claimGame.scoutRules",
      JSON.stringify({ sexes: ["horse_colt", "mare_filly"], blackType: "any", maxStarts: null, maxClaimTag: 25000, maxAge: null }),
    );
  });
  await page.reload();
  await expect(page.locator(".cg-scout-chips")).toContainText("No geldings");
  await expect(page.locator(".cg-scout-chips")).toContainText("≤ $25k");
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(8);
  await expect(page.getByText("Near Gelding")).toHaveCount(0);
  await expect(page.getByText("High Tag")).toHaveCount(0);
  await expect(page.locator(".cg-match-count")).toHaveText("8 match your rules");

  await page.evaluate(() => {
    localStorage.setItem(
      "stayblz.claimGame.scoutRules",
      JSON.stringify({
        sexes: ["horse_colt", "mare_filly"],
        allowedSexes: ["colt_horse", "filly_mare"],
        blackType: "any",
        maxStarts: null,
        maxClaimTag: 15000,
        maxClaimPrice: 15000,
        maxAge: null,
      }),
    );
  });
  await page.reload();
  await expect(page.locator(".cg-scout-chips")).toContainText("No geldings");
  await expect(page.locator(".cg-scout-chips")).toContainText("≤ $15k");
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(1);
  await expect(page.getByText("No Black Type")).toBeVisible();
  await expect(page.getByText("High Tag")).toHaveCount(0);
  await expect(page.locator(".cg-match-count")).toHaveText("1 match your rules");
});

test("at 390 the Loosen button stays clear of the bottom bar", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await page.getByRole("button", { name: "Scout Rules" }).click();
  await page.getByRole("button", { name: "Breeding Prospects (No Geldings)" }).click();
  await page.getByRole("button", { name: "Own Black-Type Only" }).click();
  await page.getByRole("button", { name: "≤ 10", exact: true }).click();
  await page.getByRole("button", { name: "Apply rules" }).click();
  const loosen = page.getByRole("button", { name: /Loosen / });
  await expect(loosen).toBeVisible();
  await loosen.scrollIntoViewIfNeeded();
  const overlap = await page.evaluate(() => {
    const button = document.querySelector<HTMLElement>(".cg-scout-loosen")?.getBoundingClientRect();
    const tabbar = document.querySelector<HTMLElement>(".gx-tabbar")?.getBoundingClientRect();
    const ask = document.querySelector<HTMLElement>(".ai-ask")?.getBoundingClientRect();
    if (!button) return ["missing Loosen"];
    const hits: string[] = [];
    for (const [name, box] of [["tabbar", tabbar], ["ask", ask]] as const) {
      if (!box || box.width < 1 || box.height < 1) continue;
      const covered = !(button.right < box.left || button.left > box.right || button.bottom < box.top || button.top > box.bottom);
      if (covered) hits.push(name);
    }
    return hits;
  });
  expect(overlap).toEqual([]);
  await saveShot(page, "claim-game-scout-rules-loosen-390.png", false);
});
