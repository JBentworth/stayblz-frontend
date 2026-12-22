import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const sires = ["Into Mischief", "Curlin", "Gun Runner"];
const tracks = ["Belmont", "Saratoga"];

function runner(index: number) {
  return {
    id: `runner-${index}`,
    horseName: index === 0 ? "Hot Filly" : index === 3 ? "Allowance Star" : `Runner ${index}`,
    sire: index === 0 ? "Into Mischief" : sires[index % sires.length],
    dam: "Sample Dam",
    damSire: "Sample Damsire",
    sex: index === 0 ? "filly" : "colt",
    claimingPrice: index === 3 ? null : 8000 + index * 1000,
    isClaiming: index !== 3,
    claimingLabel: index === 3 ? "Not a claiming race" : `CLAIM FOR $${(8000 + index * 1000).toLocaleString("en-US")}`,
    raceType: index === 3 ? "Allowance" : "Claiming",
    track: index % 2 === 0 ? "Saratoga" : "Belmont",
    raceNumber: String((index % 8) + 1),
    raceDate: `2026-12-${String(22 + (index % 7)).padStart(2, "0")}`,
    purseUsd: 45000,
    jockey: index === 0 ? "Jane Rider" : `Jockey ${index}`,
    trainer: index === 0 ? "Tom Train" : `Trainer ${index}`,
    owner: index === 0 ? "Olive Owner" : `Owner ${index}`,
    postPosition: String((index % 10) + 1),
    morningLine: "5-2",
    valueScore: index === 0 ? 500 : index === 3 ? 400 : 300 - index,
    ownBlackType: index === 0,
    ownBlackTypeText: index === 0 ? "At 2: 1st Spinaway S." : "",
    damBlackType: index === 0,
    firstDamText: index === 0 ? "1st Frizette S." : "",
    classDrop: index === 0,
    breedingUpside: index === 0,
  };
}

const runners = Array.from({ length: 22 }, (_, index) => runner(index));

function matches(row: ReturnType<typeof runner>, url: URL): boolean {
  const sire = (url.searchParams.get("sire") ?? "").toLowerCase();
  if (sire && row.sire.toLowerCase() !== sire) return false;
  const track = (url.searchParams.get("track") ?? "").toLowerCase();
  if (track && row.track.toLowerCase() !== track) return false;
  if (url.searchParams.get("claimingOnly") === "1" && row.isClaiming === false) return false;
  const q = (url.searchParams.get("q") ?? "").toLowerCase();
  if (q && ![row.horseName, row.jockey, row.trainer, row.owner].join(" ").toLowerCase().includes(q)) return false;
  return true;
}

async function install(page: Page) {
  const boardUrls: URL[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false } });
    }
    if (path === "/api/claim-game/picks") {
      return route.fulfill({ json: { picks: [], nearMisses: [], exactMatchCount: 0, updatedAt: "2026-12-21T18:00:00.000Z" } });
    }
    if (path === "/api/claim-game/preferences") return route.fulfill({ status: 404, json: {} });
    if (path === "/api/claim-game/board") {
      boardUrls.push(url);
      const limit = Number(url.searchParams.get("limit") ?? "15") || 15;
      const offset = Number(url.searchParams.get("offset") ?? "0") || 0;
      const sort = url.searchParams.get("sort") ?? "hottest";
      const rows = runners.filter((row) => matches(row, url)).slice().sort((left, right) => {
        if (sort === "date") return left.raceDate.localeCompare(right.raceDate);
        if (sort === "price") return (right.claimingPrice ?? -1) - (left.claimingPrice ?? -1);
        return right.valueScore - left.valueScore;
      });
      await new Promise((resolve) => setTimeout(resolve, 350));
      return route.fulfill({
        json: {
          entries: rows.slice(offset, offset + limit),
          totalEntries: rows.length,
          hasMore: offset + limit < rows.length,
          availableSires: sires,
          tracks,
        },
      });
    }
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { items: [] } });
    return route.fulfill({ json: {} });
  });
  return boardUrls;
}

test("race entries page 14 days at a time, hottest first, with icons and a sire filter", async ({ page }) => {
  const boardUrls = await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await page.getByRole("tab", { name: "Race Entries" }).click();
  const loader = page.locator(".sb-startup.is-inline");
  await expect(loader).toBeVisible();
  await expect(loader.locator(".sb-startup-mark")).toBeVisible();
  await expect(loader).toContainText("Loading race entries…");
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.locator(".cg-pick")).toHaveCount(15);
  await expect(page.getByRole("radio", { name: "Hottest" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: "15 per page" })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);

  const raceUrls = () => boardUrls.filter((url) => url.searchParams.get("days") === "14");
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("limit") === "15" && url.searchParams.get("offset") === "0" && url.searchParams.get("sort") === "hottest")).toBe(true);
  expect(boardUrls.some((url) => url.searchParams.get("days") === "60")).toBe(false);
  expect(raceUrls().length).toBeLessThan(5);

  const hot = page.locator(".cg-pick").first();
  await expect(hot).toContainText("Hot Filly");
  await expect(hot.getByRole("button", { name: /Own black type/ })).toBeVisible();
  await expect(hot.getByRole("button", { name: /1st-dam black type/ })).toBeVisible();
  await expect(hot.getByRole("button", { name: "Class drop" })).toBeVisible();
  await expect(hot.getByRole("button", { name: /Breeding upside/ })).toBeVisible();
  await hot.getByRole("button", { name: /Own black type/ }).click();
  await expect(hot).toContainText("At 2: 1st Spinaway S.");
  await expect(hot.getByText("Jockey Jane Rider")).toBeVisible();
  await expect(hot.getByText("Owner Olive Owner")).toBeVisible();
  await expect(hot.getByText("ML 5-2")).toBeVisible();

  await page.getByRole("radio", { name: "10 per page" }).click();
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  await expect(page.locator(".cg-pick")).toHaveCount(10);
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("limit") === "10" && url.searchParams.get("offset") === "0")).toBe(true);

  await page.getByRole("radio", { name: "20 per page" }).click();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.locator(".cg-pick")).toHaveCount(20);

  await page.getByRole("radio", { name: "15 per page" }).click();
  await expect(page.locator(".cg-pick")).toHaveCount(15);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.locator(".cg-pick")).toHaveCount(7);
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("limit") === "15" && url.searchParams.get("offset") === "15")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Prev" }).click();
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();

  await page.getByRole("combobox", { name: "Sire" }).click();
  await page.getByRole("option", { name: "Into Mischief" }).click();
  await expect(page.getByRole("button", { name: "Clear sire Into Mischief" })).toBeVisible();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("sire") === "Into Mischief")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await expect(page.getByText("Runner 1", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear sire Into Mischief" }).click();
  await expect(page.getByText("Runner 1", { exact: true })).toBeVisible();

  await page.getByLabel("Search race entries").fill("Jane Rider");
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await expect(page.getByText("Runner 1", { exact: true })).toHaveCount(0);
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("q") === "Jane Rider")).toBe(true);
  await page.getByLabel("Search race entries").fill("");
  await expect(page.getByText("Runner 1", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Saratoga" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("track") === "Saratoga")).toBe(true);
  await page.getByRole("button", { name: "All tracks" }).click();

  await page.getByRole("switch", { name: "Claiming races only" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("claimingOnly") === "1")).toBe(true);
  await expect(page.getByText("Allowance Star", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await page.getByRole("switch", { name: "Claiming races only" }).click();

  await page.getByLabel("Search race entries").fill("zzzz-no-horse");
  await expect(page.getByRole("heading", { name: "No horses match" })).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);

  for (const width of [768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `no horizontal overflow at ${width}`).toBeLessThanOrEqual(1);
  }
});
