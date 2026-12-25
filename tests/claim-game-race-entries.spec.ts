import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const sires = [
  "Into Mischief",
  "Curlin",
  "Gun Runner",
  ...Array.from({ length: 57 }, (_, index) => `Sire ${String(index + 1).padStart(2, "0")}`),
  "Zebra Sire",
];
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
    damBlackType: index === 0 || index === 1,
    damBlackTypeText: index === 0 ? "1st Frizette S." : index === 1 ? "Dam won the Test S." : "",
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
  const date = url.searchParams.get("date") ?? "";
  if (date && !row.raceDate.startsWith(date)) return false;
  if (url.searchParams.get("claimingOnly") === "1" && row.isClaiming === false) return false;
  if (url.searchParams.get("nonClaiming") === "1" && row.isClaiming !== false) return false;
  const min = url.searchParams.get("minClaim");
  const max = url.searchParams.get("maxClaim");
  if (min != null && min !== "" && (row.claimingPrice == null || row.claimingPrice < Number(min))) return false;
  if (max != null && max !== "" && (row.claimingPrice == null || row.claimingPrice > Number(max))) return false;
  const sex = url.searchParams.get("sex");
  if (sex) {
    const wanted = sex.split(",").map((item) => item.trim()).filter(Boolean);
    const group = row.sex === "filly" || row.sex === "mare" ? "fm" : row.sex === "gelding" ? "gelding" : "ce";
    if (wanted.length && !wanted.includes(group)) return false;
  }
  const signal = url.searchParams.get("signal");
  if (signal) {
    const wanted = signal.split(",").map((item) => item.trim()).filter(Boolean);
    const hit = wanted.some((id) => (
      (id === "own" && row.ownBlackType)
      || (id === "dam" && row.damBlackType)
      || (id === "drop" && row.classDrop)
      || (id === "breeding" && row.breedingUpside)
    ));
    if (!hit) return false;
  }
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
          dates: ["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29"],
        },
      });
    }
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { items: [] } });
    return route.fulfill({ json: {} });
  });
  return boardUrls;
}

test("race entries page 14 days at a time, hottest first, with icons and a sire filter", async ({ page }) => {
  test.setTimeout(90_000);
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
  await expect(page.getByRole("button", { name: /Sort/ })).toContainText("Hottest claims first");
  await expect(page.getByRole("button", { name: /Per page/ })).toContainText("15");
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
  await expect(hot.locator(".cg-bt-lines")).toContainText("Horse");
  await expect(hot.locator(".cg-bt-lines")).toContainText("At 2: 1st Spinaway S.");
  await expect(hot.locator(".cg-bt-lines")).toContainText("Dam");
  await expect(hot.locator(".cg-bt-lines")).toContainText("1st Frizette S.");
  await expect(page.locator(".cg-pick").filter({ hasText: "Runner 2" }).locator(".cg-bt-lines")).toHaveCount(0);
  await hot.getByRole("button", { name: /Own black type/ }).click();
  await expect(hot).toContainText("At 2: 1st Spinaway S.");
  await expect(hot.getByText("Jockey Jane Rider")).toBeVisible();
  await expect(hot.getByText("Owner Olive Owner")).toBeVisible();
  await expect(hot.getByText("ML 5-2")).toBeVisible();

  await page.getByRole("button", { name: /Sort/ }).click();
  await page.getByRole("option", { name: "Race date" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("sort") === "date")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Sort/ }).click();
  await page.getByRole("option", { name: "Claim price" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("sort") === "price")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Sort/ }).click();
  await page.getByRole("option", { name: "Hottest claims first" }).click();
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: /Per page/ }).click();
  await page.getByRole("option", { name: "10", exact: true }).click();
  await expect(page.getByText("Page 1 of 3")).toBeVisible();
  await expect(page.locator(".cg-pick")).toHaveCount(10);
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("limit") === "10" && url.searchParams.get("offset") === "0")).toBe(true);

  await page.getByRole("button", { name: /Per page/ }).click();
  await page.getByRole("option", { name: "20", exact: true }).click();
  await expect(page.getByText("Page 1 of 2")).toBeVisible();
  await expect(page.locator(".cg-pick")).toHaveCount(20);

  await page.getByRole("button", { name: /Per page/ }).click();
  await page.getByRole("option", { name: "15", exact: true }).click();
  await expect(page.locator(".cg-pick")).toHaveCount(15);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page.locator(".cg-pick")).toHaveCount(7);
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("limit") === "15" && url.searchParams.get("offset") === "15")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Prev" }).click();
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Filters" }).click();
  const filters = page.getByRole("dialog", { name: "Filters" });
  await expect(filters.getByRole("heading", { name: "Filters" })).toBeVisible();
  await expect(filters.getByText("Narrow the entries without leaving the list")).toBeVisible();
  await expect(page.locator("select, input[type='checkbox'], input[type='radio']")).toHaveCount(0);

  await expect(filters.getByLabel("Search race entries")).toHaveCount(0);
  await expect(filters.getByText("Search / Horse")).toHaveCount(0);
  await filters.getByRole("button", { name: /Race Date/ }).click();
  await expect(filters.getByRole("option", { name: "Dec 29, 2026" })).toBeVisible();
  await filters.getByRole("option", { name: "Any date" }).click();
  await filters.getByRole("button", { name: /Sire/ }).click();
  await expect(filters.getByText("Keep typing")).toHaveCount(0);
  await expect(filters.getByRole("option", { name: "Zebra Sire" })).toHaveCount(1);
  await filters.getByLabel("Find a sire").fill("Gun");
  await expect(filters.getByRole("option", { name: "Gun Runner" })).toBeVisible();
  await expect(filters.getByRole("option", { name: "Curlin" })).toHaveCount(0);
  await filters.getByLabel("Find a sire").fill("");
  await filters.getByRole("option", { name: "Into Mischief" }).click();
  await expect(filters.getByRole("button", { name: /Show \d+ horses?/ })).toBeVisible();
  await expect(page.getByText("Runner 1", { exact: true })).toBeVisible();
  await filters.getByRole("button", { name: /Show/ }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("sire") === "Into Mischief" && url.searchParams.get("offset") === "0")).toBe(true);
  await expect(filters).toBeHidden();
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await expect(page.getByText("Runner 1", { exact: true })).toHaveCount(0);
  await expect(page.locator(".cg-filter-badge")).toHaveText("1");
  await expect(page.getByLabel("Active filters")).toContainText("Into Mischief");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByText("Runner 1", { exact: true })).toBeVisible();
  await expect(page.locator(".cg-filter-badge")).toHaveCount(0);

  await page.getByRole("button", { name: "Filters" }).click();
  await filters.getByRole("button", { name: /^Track,/ }).click();
  await filters.getByRole("option", { name: "Saratoga" }).click();
  await expect(filters.getByRole("button", { name: /Show \d+ horses/ })).toBeVisible();
  await filters.getByRole("button", { name: /Show/ }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("track") === "Saratoga")).toBe(true);
  await page.getByRole("button", { name: "Clear all" }).click();
  await page.getByRole("button", { name: "Filters" }).click();

  await filters.getByRole("radio", { name: "Claiming only" }).click();
  await expect(filters.getByRole("button", { name: /Show \d+ horses/ })).toBeVisible();
  await filters.getByRole("button", { name: /Show/ }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("claimingOnly") === "1")).toBe(true);
  await expect(page.getByText("Allowance Star", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).click();
  await filters.getByRole("radio", { name: "Non-claiming" }).click();
  await expect(filters.getByRole("button", { name: "Show 1 horse" })).toBeVisible();
  await filters.getByRole("button", { name: "Show 1 horse" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("nonClaiming") === "1")).toBe(true);
  await expect(page.getByText("Allowance Star", { exact: true })).toBeVisible();
  await expect(page.getByText("Hot Filly", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear all" }).click();
  await page.getByRole("button", { name: "Filters" }).click();

  await filters.getByLabel("Minimum claim price").fill("20000");
  await expect(filters.getByLabel("Minimum claim price")).toHaveValue("20,000");
  await filters.getByLabel("Maximum claim price").fill("50000");
  await expect(filters.getByLabel("Maximum claim price")).toHaveValue("50,000");
  await expect(filters.getByRole("button", { name: "Show 10 horses" })).toBeVisible();
  await filters.getByRole("button", { name: "Show 10 horses" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("minClaim") === "20000" && url.searchParams.get("maxClaim") === "50000" && url.searchParams.get("offset") === "0")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Runner 12", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear all" }).click();
  await page.getByRole("button", { name: "Filters" }).click();
  await expect(filters.getByRole("button", { name: "Show 22 horses" })).toBeVisible();

  await filters.getByRole("button", { name: "Mares & Fillies" }).click();
  await expect(filters.getByRole("button", { name: "Any sex" })).toHaveAttribute("aria-pressed", "false");
  await expect(filters.getByRole("button", { name: "Mares & Fillies" })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: "Show 1 horse" })).toBeVisible();
  await filters.getByRole("button", { name: "Show 1 horse" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("sex") === "fm")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await expect(page.getByText("Runner 1", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Filters" }).click();
  await filters.getByRole("button", { name: "Colts & Entires" }).click();
  await expect(filters.getByRole("button", { name: "Mares & Fillies" })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: "Colts & Entires" })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: "Show 22 horses" })).toBeVisible();
  await filters.getByRole("button", { name: "Mares & Fillies" }).click();
  await expect(filters.getByRole("button", { name: /Show \d+ horses/ })).toBeVisible();
  await filters.getByRole("button", { name: /Show/ }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("sex") === "ce")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Runner 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear all" }).click();
  await page.getByRole("button", { name: "Filters" }).click();
  await filters.getByRole("button", { name: "Mares & Fillies" }).click();
  await filters.getByRole("button", { name: "Colts & Entires" }).click();
  await expect(filters.getByRole("button", { name: "Show 22 horses" })).toBeVisible();
  await filters.getByRole("button", { name: "Show 22 horses" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("sex") === "fm,ce")).toBe(true);
  await expect(page.getByLabel("Active filters")).toContainText("Mares & Fillies");
  await expect(page.getByLabel("Active filters")).toContainText("Colts & Entires");
  await expect(page.locator(".cg-filter-badge")).toHaveText("2");
  await page.getByRole("button", { name: "Filters" }).click();
  await filters.getByRole("button", { name: "Any sex" }).click();
  await expect(filters.getByRole("button", { name: "Any sex" })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: "Mares & Fillies" })).toHaveAttribute("aria-pressed", "false");
  await filters.getByRole("button", { name: /Show/ }).click();
  await expect(page.locator(".cg-filter-badge")).toHaveCount(0);
  await page.getByRole("button", { name: "Filters" }).click();

  await filters.getByRole("button", { name: "Own black type" }).click();
  await filters.locator(".cg-go").click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("signal") === "own")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await expect(page.getByText("Runner 1", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Filters" }).click();
  await filters.getByRole("button", { name: "Any", exact: true }).click();
  await filters.getByRole("button", { name: "Own black type" }).click();
  await filters.getByRole("button", { name: "1st-dam black type" }).click();
  await expect(filters.getByRole("button", { name: "Own black type" })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: "1st-dam black type" })).toHaveAttribute("aria-pressed", "true");
  await expect(filters.getByRole("button", { name: "Show 2 horses" })).toBeVisible();
  await filters.getByRole("button", { name: "Show 2 horses" }).click();
  await expect.poll(() => raceUrls().some((url) => url.searchParams.get("signal") === "own,dam")).toBe(true);
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();
  await expect(page.getByText("Runner 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Runner 2", { exact: true })).toHaveCount(0);
  await expect(page.locator(".cg-filter-badge")).toHaveText("2");
  await expect(page.getByLabel("Active filters")).toContainText("Own black type");
  await expect(page.getByLabel("Active filters")).toContainText("1st-dam black type");
  await page.getByRole("button", { name: "Filters" }).click();
  await filters.getByRole("button", { name: "Class drop" }).click();
  await expect(filters.getByRole("button", { name: /Show \d+ horses?/ })).toBeVisible();
  await filters.getByRole("button", { name: "Breeding upside" }).click();
  await filters.getByRole("button", { name: /Show/ }).click();
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Filters" }).click();
  await filters.getByRole("button", { name: "Any", exact: true }).click();
  await filters.getByRole("button", { name: /^Track,/ }).click();
  await filters.getByRole("option", { name: "Belmont" }).click();
  await filters.getByRole("button", { name: "Own black type" }).click();
  await expect(filters.getByRole("button", { name: "Show 0 horses" })).toBeVisible();
  await filters.getByRole("button", { name: "Show 0 horses" }).click();
  await expect(page.getByRole("heading", { name: "No horses match" })).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByText("Hot Filly", { exact: true })).toBeVisible();

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.getByRole("button", { name: "Filters" }).click();
    await expect(filters.getByRole("button", { name: "Close" })).toBeVisible();
    await expect(filters.getByRole("button", { name: /Show \d+ horses/ })).toBeVisible();
    const closeBox = await filters.getByRole("button", { name: "Close" }).boundingBox();
    const showBox = await filters.getByRole("button", { name: /Show/ }).boundingBox();
    expect(Math.round(closeBox?.height ?? 0), `close tap target at ${width}`).toBeGreaterThanOrEqual(44);
    expect(Math.round(showBox?.height ?? 0), `show tap target at ${width}`).toBeGreaterThanOrEqual(44);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `no horizontal overflow at ${width}`).toBeLessThanOrEqual(1);
    if (width === 1280) {
      await filters.getByRole("button", { name: "Close" }).click();
      await page.getByRole("switch", { name: "Dark mode" }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await page.getByRole("button", { name: "Filters" }).click();
      await expect(filters.getByRole("button", { name: /Show \d+ horses/ })).toBeVisible();
      await expect.poll(async () => {
        const gradients = await filters.locator("button").evaluateAll((buttons) => buttons
          .map((button) => ({
            name: (button.getAttribute("aria-label") || button.textContent || "").replace(/\s+/g, " ").trim(),
            image: getComputedStyle(button).backgroundImage,
          }))
          .filter((row) => row.image.includes("gradient")));
        return gradients.length === 1 ? gradients[0]?.name ?? "" : "";
      }).toMatch(/Show \d+ horses/);
    }
    await filters.getByRole("button", { name: "Close" }).click();
    await expect(filters).toBeHidden();
  }
});
