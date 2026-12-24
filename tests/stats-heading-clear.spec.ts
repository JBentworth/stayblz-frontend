import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/people") {
      const records = Array.from({ length: 24 }, (_, index) => ({
        kind: "jockey",
        name: `Jockey ${index + 1}`,
        rides: 4,
        wins: 1,
        places: 2,
        winRate: 0.25,
        upcoming: 0,
        tracks: 1,
        lastRide: "2026-12-20",
      }));
      return json({ building: false, updatedAt: new Date().toISOString(), coverage: { from: "2026-11-24", to: "2026-12-26" }, records, nextOffset: null, total: 24 });
    }
    return json({});
  });
}

test("the Entries and Results heading stays behind the sticky header on Stats", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/stayblz-data?tab=stats");
  await expect(page.getByRole("heading", { name: "Entries & Results." })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 155));
  await page.waitForTimeout(400);
  const state = await page.evaluate(() => {
    const header = document.querySelector(".gx-header") as HTMLElement;
    const heading = document.querySelector(".cm-hero h1") as HTMLElement;
    const headerBox = header.getBoundingClientRect();
    const headingBox = heading.getBoundingClientRect();
    const background = getComputedStyle(header).backgroundColor;
    const alphaMatch = background.match(/^rgba\([^)]*,\s*([0-9.]+)\s*\)$/);
    const alpha = alphaMatch ? Number(alphaMatch[1]) : background === "transparent" ? 0 : 1;
    return {
      overlap: headingBox.top < headerBox.bottom - 1,
      background,
      alpha: (() => {
        const alphaMatch = background.match(/^rgba\([^)]*,\s*([0-9.]+)\s*\)$/);
        return alphaMatch ? Number(alphaMatch[1]) : background === "transparent" ? 0 : 1;
      })(),
      covered: (() => {
        const x = headingBox.left + 12;
        const y = Math.min(headingBox.bottom - 2, headerBox.bottom - 2);
        const top = document.elementFromPoint(x, y);
        return !!top && (top === header || header.contains(top));
      })(),
      alpha,
      zIndex: Number(getComputedStyle(header).zIndex),
      scrollMargin: getComputedStyle(heading).scrollMarginTop,
      filter: getComputedStyle(header).backdropFilter || getComputedStyle(header).webkitBackdropFilter,
    };
  });
  expect(state.overlap).toBe(false);
  expect(state.scrollMargin).not.toBe("0px");
  await page.screenshot({ path: `${SHOTS}/stats-heading-clear-1280.png`, fullPage: false, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 140));
  const mobileCovered = await page.evaluate(() => {
    const header = document.querySelector(".gx-header") as HTMLElement;
    const heading = document.querySelector(".cm-hero h1") as HTMLElement;
    const headingBox = heading.getBoundingClientRect();
    const headerBox = header.getBoundingClientRect();
    return headingBox.top >= headerBox.bottom - 1;
  });
  expect(mobileCovered).toBe(true);
  await page.screenshot({ path: `${SHOTS}/stats-heading-clear-390.png`, fullPage: false, animations: "disabled" });
});
