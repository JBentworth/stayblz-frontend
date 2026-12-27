import { test, expect, type Page } from "@playwright/test";
import { mockWorkspace } from "./workspace-fixture";

// Jason (iPhone): on a long page the mobile bottom tab bar and the Stayblz AI orb floated up into the middle of
// the screen while the page scrolled on below them. iPhone Safari traps position:fixed inside html/body/#root when
// those boxes are height: 100% (one viewport tall), so the bar rode up with that box. Every API is mocked.

async function mockMember(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "member", displayName: "Racing Member", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { nominationsCalendar: true } });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: false } });
    return route.fulfill({ status: 200, json: {} });
  });
}

async function measure(page: Page) {
  return page.evaluate(() => {
    const bar = document.querySelector(".gx-tabbar")!.getBoundingClientRect();
    const orb = document.querySelector(".ai-orb")?.getBoundingClientRect();
    const root = document.getElementById("root")!;
    return {
      scrollY: Math.round(window.scrollY),
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      barTop: Math.round(bar.top),
      barBottom: Math.round(bar.bottom),
      orbBottom: orb ? Math.round(orb.bottom) : null,
      rootHeight: Math.round(root.getBoundingClientRect().height),
      bodyHeight: Math.round(document.body.getBoundingClientRect().height),
    };
  });
}

for (const engineNote of ["mobile"]) {
  test(`phone bottom tab bar stays pinned to the bottom while a tall page scrolls (${engineNote})`, async ({ page }) => {
    await mockMember(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");
    const bar = page.getByRole("navigation", { name: "Quick navigation" });
    await expect(bar).toBeVisible();
    await page.waitForTimeout(1200);

    // Make the page a tall runner list (1200px+ of scroll) whatever the mocked dashboard renders.
    await page.evaluate(() => {
      const main = document.querySelector(".gx-content") ?? document.body;
      const spacer = document.createElement("div");
      spacer.setAttribute("data-test-spacer", "");
      spacer.style.height = "2400px";
      main.appendChild(spacer);
    });
    const start = await measure(page);
    expect(start.scrollHeight).toBeGreaterThan(844 + 1200);

    const maxScroll = start.scrollHeight - 844;
    for (const y of [0, 400, 900, 1500, maxScroll]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(150);
      const m = await measure(page);
      expect(m.scrollY, `scrolled to ${y}`).toBeGreaterThan(y > 0 ? 0 : -1);
      // Pinned near the viewport bottom: never mid-screen.
      expect(m.barBottom, `tab bar bottom at scroll ${m.scrollY}`).toBeLessThanOrEqual(844);
      expect(m.barBottom, `tab bar bottom at scroll ${m.scrollY}`).toBeGreaterThanOrEqual(800);
      expect(m.barTop, `tab bar top at scroll ${m.scrollY}`).toBeGreaterThan(700);
      if (m.orbBottom !== null) {
        // The orb sits just above the tab bar, not floating mid-screen.
        expect(m.orbBottom, `orb bottom at scroll ${m.scrollY}`).toBeLessThanOrEqual(m.barTop);
        expect(m.orbBottom, `orb bottom at scroll ${m.scrollY}`).toBeGreaterThan(600);
      }
      // The root boxes grow with the page instead of staying one viewport tall.
      expect(m.rootHeight).toBeGreaterThan(844 + 1200);
      expect(m.bodyHeight).toBeGreaterThan(844 + 1200);
    }

    await page.evaluate((top) => window.scrollTo(0, top), 1500);
    await page.waitForTimeout(200);
    await page.screenshot({ path: "/workspace/mobile-bottom-nav-after.png" });

    // The end of the page keeps room under the last item so the tab bar does not cover it.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(200);
    const end = await measure(page);
    expect(end.barBottom).toBeGreaterThanOrEqual(800);
    expect(end.barBottom).toBeLessThanOrEqual(844);
    const padding = await page.locator(".gx-main").evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
    expect(padding).toBeGreaterThanOrEqual(66);
  });
}

test("chat keeps its one-screen app layout on a phone", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/messages");
  await page.waitForSelector(".gx-shell");
  await page.waitForTimeout(1200);
  const m = await page.evaluate(() => ({
    app: !!document.querySelector(".gx-shell.is-app-page"),
    rootHeight: Math.round(document.getElementById("root")!.getBoundingClientRect().height),
    scrollHeight: document.documentElement.scrollHeight,
  }));
  expect(m.app).toBe(true);
  expect(m.rootHeight).toBe(844);
  expect(m.scrollHeight).toBeLessThanOrEqual(846);
});

test("desktop keeps the sidebar layout with no bottom tab bar", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await page.waitForSelector(".gx-shell");
  await page.waitForTimeout(1200);
  await expect(page.locator(".gx-tabbar")).toBeHidden();
  await expect(page.locator(".gx-sidebar")).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 1200));
  const side = await page.locator(".gx-sidebar").boundingBox();
  expect(side).not.toBeNull();
  expect(Math.round(side!.y)).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  await page.screenshot({ path: "/workspace/bottom-nav-float/desktop-1280.png" });
});
