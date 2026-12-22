/**
 * Claim Game polish: cancelled fetches, Retry, URL paging, black-type table,
 * and race-type copy. Fixture horses only.
 */
import { expect, test, type Page, type Route } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const timeoutCopy = "Stayblz is taking too long to answer. Please try again in a moment.";

function runner(index: number) {
  const claiming = index !== 3;
  return {
    id: `runner-${index}`,
    horseName: index === 0 ? "Hot Filly" : index === 1 ? "Meadow Star" : index === 2 ? "Briefless Type" : `Runner ${index}`,
    sire: "Into Mischief",
    dam: "Sample Dam",
    damSire: "Sample Damsire",
    sex: index === 0 ? "filly" : "colt",
    claimingPrice: claiming ? 8000 + index * 1000 : null,
    isClaiming: claiming,
    claimingLabel: claiming ? `CLAIM FOR $${(8000 + index * 1000).toLocaleString("en-US")}` : "Not a claiming race",
    raceType: index === 1 ? "CLAIMING / CLAIMING" : claiming ? "CLAIMING" : "Allowance",
    raceConditions: index === 1 ? "Meadowlands Handicap" : claiming ? "CLAIMING" : "Allowance",
    track: index === 1 ? "Meadowlands" : "Saratoga",
    raceNumber: String((index % 8) + 1),
    raceDate: "2026-12-23",
    ownBlackType: index === 0 || index === 2,
    ownBlackTypeText: index === 0 ? "At 2: 1st Spinaway S." : index === 2 ? "At 3: stakes-placed" : "",
    damBlackType: index === 0,
    damBlackTypeText: index === 0 ? "1st Frizette S." : "",
    ownStakesWinner: index === 0,
    ownStakesPlaced: index === 0 || index === 2,
    damStakesWinner: index === 0 ? false : null,
    damStakesPlaced: index === 0,
    whySummary: index === 2 ? "" : "Entered for a claiming tag.",
    summaryNotes: index === 2 ? "" : undefined,
  };
}

const runners = Array.from({ length: 22 }, (_, index) => runner(index));

function pageOf(url: URL) {
  const limit = Number(url.searchParams.get("limit") || "15");
  const offset = Number(url.searchParams.get("offset") || "0");
  return {
    totalEntries: runners.length,
    hasMore: offset + limit < runners.length,
    tracks: ["Saratoga", "Meadowlands"],
    dates: ["2026-12-23"],
    entries: runners.slice(offset, offset + limit),
    limit,
    offset,
  };
}

async function install(
  page: Page,
  options: {
    holdLimit?: string;
    failOnce?: boolean;
    theme?: "light" | "dark";
  } = {},
) {
  let releaseHold = () => {};
  const held = new Promise<void>((resolve) => {
    releaseHold = resolve;
  });
  let failBoard = Boolean(options.failOnce);
  const boardLimits: string[] = [];
  await page.addInitScript((theme) => localStorage.setItem("stayblz.theme", theme), options.theme ?? "light");
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false } });
    }
    if (path === "/api/claim-game/preferences") {
      return route.fulfill({ json: { rules: { allowedSexes: ["colt_horse", "filly_mare", "gelding"], blackType: "any", maxStarts: null, maxClaimPrice: null, maxAge: null } } });
    }
    if (path === "/api/claim-game/picks") {
      return route.fulfill({ json: { picks: runners.slice(0, 3), nearMisses: [], updatedAt: "2026-12-22T18:00:00.000Z" } });
    }
    if (path === "/api/claim-game/board") {
      const limit = url.searchParams.get("limit") || "";
      boardLimits.push(limit);
      if (failBoard) {
        return route.fulfill({ status: 504, json: { error: timeoutCopy } });
      }
      if (options.holdLimit && limit === options.holdLimit) await held;
      return route.fulfill({ json: pageOf(url) });
    }
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
  return {
    releaseHold,
    boardLimits,
    allowBoard: () => {
      failBoard = false;
    },
  };
}

async function noOverflow(page: Page, width: number) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `no horizontal overflow at ${width}`).toBeLessThanOrEqual(1);
}

test("race entries Retry recovers from a timeout and URL keeps page and per page", async ({ page }) => {
  const api = await install(page, { failOnce: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/claim-game?tab=entries");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText(timeoutCopy);
  await expect(alert.getByRole("button", { name: "Retry" })).toBeVisible();
  api.allowBoard();
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Hot Filly")).toBeVisible();
  await expect(page.getByRole("button", { name: /Per page/ })).toContainText("15");

  await page.getByRole("button", { name: /Per page/ }).click();
  await page.getByRole("option", { name: "10" }).click();
  await expect(page).toHaveURL(/perPage=10/);
  await expect(page.locator(".cg-pick")).toHaveCount(10);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText("Page 2 of")).toBeVisible();
  const pageTwoHorse = await page.locator(".cg-pick-name").first().innerText();
  await page.reload();
  await expect(page.getByRole("tab", { name: "Race Entries" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Per page/ })).toContainText("10");
  await expect(page.getByText("Page 2 of")).toBeVisible();
  await expect(page.locator(".cg-pick-name").first()).toHaveText(pageTwoHorse);
});

test("changing Per page aborts the in-flight board request", async ({ page }) => {
  const api = await install(page, { holdLimit: "20" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game?tab=entries&perPage=20");
  await expect(page.locator(".sb-startup.is-inline")).toBeVisible();
  await page.getByRole("button", { name: /Per page/ }).click();
  await page.getByRole("option", { name: "10" }).click();
  await expect(page.locator(".cg-pick")).toHaveCount(10);
  await expect(page.getByText(timeoutCopy)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Per page/ })).toContainText("10");
  api.releaseHold();
  await expect(page.locator(".cg-pick")).toHaveCount(10);
  expect(api.boardLimits).toContain("20");
  expect(api.boardLimits).toContain("10");
});

async function expectBlackTypeYesNo(card: ReturnType<Page["locator"]>) {
  await expect(card.getByRole("table")).toBeVisible();
  await expect(card.getByRole("row", { name: /Own black type/ })).toContainText("Yes");
  await expect(card.getByRole("row", { name: /Dam black type/ })).toContainText("Yes");
  await expect(card.getByRole("row", { name: /Horse stakes winner/ })).toContainText("Yes");
  await expect(card.getByRole("row", { name: /Dam stakes winner/ })).toContainText("No");
  await expect(card.getByRole("row", { name: /Own black type/ })).not.toContainText("True");
  await expect(card.getByRole("row", { name: /Dam stakes winner/ })).not.toContainText("False");
}

test("cards show a Yes/No black-type table and clean race-type copy", async ({ page }) => {
  for (const theme of ["light", "dark"] as const) {
    await install(page, { theme });
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
      await page.goto("/claim-game?tab=entries&perPage=10");
      const card = page.locator(".cg-pick").filter({ hasText: "Hot Filly" });
      await expectBlackTypeYesNo(card);
      await expect(card.locator(".cg-bt-lines")).toContainText("At 2: 1st Spinaway S.");
      await expect(card.locator(".cg-bt-lines")).toContainText("1st Frizette S.");
      await expect(page.getByText("CLAIMING / CLAIMING")).toHaveCount(0);
      const meadow = page.locator(".cg-pick").filter({ hasText: "Meadow Star" });
      await expect(meadow.getByText("Meadowlands Handicap")).toBeVisible();
      await expect(meadow.getByRole("row", { name: /Dam stakes winner/ })).toContainText("—");
      const brief = page.locator(".cg-pick").filter({ hasText: "Briefless Type" });
      await expect(brief.locator(".cg-bt-lines")).toContainText("At 3: stakes-placed");
      await expect(brief.getByText("No scout brief is published for this horse yet.")).toHaveCount(0);
      await expect(page.locator("select")).toHaveCount(0);
      await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
      await noOverflow(page, width);

      await page.goto("/claim-game");
      await expect(page.getByRole("tab", { name: "Top 20 Picks" })).toHaveAttribute("aria-selected", "true");
      await expectBlackTypeYesNo(page.locator(".cg-pick").filter({ hasText: "Hot Filly" }));
      await noOverflow(page, width);
    }
  }
});
