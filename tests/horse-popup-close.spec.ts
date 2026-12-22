import { expect, test, type Page } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

async function mockPopup(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((nextTheme) => localStorage.setItem("stayblz.theme", nextTheme), theme);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/horse") {
      return route.fulfill({
        json: {
          name: "Wheresthewire",
          code: "gallops",
          countries: ["us"],
          starts: 0,
          wins: 0,
          places: 0,
          lastStart: null,
          nextEntry: {
            date: "2026-12-20",
            track: "Los Alamitos",
            slug: "los-alamitos",
            raceNumber: 3,
            startTime: "2026-12-21T02:11:00Z",
          },
          jockey: "Pedro Flores",
          trainer: "Felix L Gonzalez",
          history: Array.from({ length: 10 }, (_, i) => ({
            date: `2026-11-${String(10 + i).padStart(2, "0")}`,
            code: "gallops",
            timezone: "America/Los_Angeles",
            track: "Los Alamitos",
            slug: "los-alamitos",
            country: "us",
            raceNumber: i + 1,
            raceName: "Claiming",
            startTime: "2026-11-10T21:00:00Z",
            status: "final",
            position: 2,
            scratched: false,
            jockey: "Pedro Flores",
            trainer: "Felix L Gonzalez",
          })),
        },
      });
    }
    if (path === "/api/stayblz-data/formfav/search") return route.fulfill({ json: { results: [] } });
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          careerStats: { starts: 0, wins: 0, earningsUsd: 0 },
          races: Array.from({ length: 10 }, (_, i) => ({
            date: `2026-11-${String(10 + i).padStart(2, "0")}`,
            track: "Los Alamitos",
            raceNumber: i + 1,
            status: "finished",
            finishPosition: 2,
            fieldSize: 6,
            jockey: "Pedro Flores",
            trainer: "Felix L Gonzalez",
            video: null,
          })),
        },
      });
    }
    if (path === "/api/public/racing-horses/share") {
      return route.fulfill({
        json: { name: "Wheresthewire", trainer: "Felix L Gonzalez", sire: "Midnight Storm", dam: "Princess Amanzi", damSire: "", sex: "filly", age: 2 },
      });
    }
    if (path.endsWith("/claim-value")) return route.fulfill({ status: 404, json: { error: "missing" } });
    if (path === "/api/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    if (path === "/api/stayblz-data/formfav/horses") {
      return route.fulfill({
        json: {
          building: false,
          updatedAt: new Date().toISOString(),
          coverage: { from: today(), to: today() },
          records: [
            {
              name: "Wheresthewire",
              code: "gallops",
              countries: ["us"],
              starts: 0,
              wins: 0,
              places: 0,
              lastStart: null,
              nextEntry: null,
              jockey: "Pedro Flores",
              trainer: "Felix L Gonzalez",
            },
          ],
          nextOffset: null,
          total: 1,
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function saveShot(page: Page, file: string) {
  const dest = test.info().outputPath(file);
  await page.screenshot({ path: dest, fullPage: false });
  await mkdir("/opt/cursor/artifacts", { recursive: true }).catch(() => undefined);
  await copyFile(dest, `/opt/cursor/artifacts/${file}`).catch(() => undefined);
}

async function setSafeArea(page: Page, top = 59, bottom = 34) {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setSafeAreaInsetsOverride", { insets: { top, left: 0, bottom, right: 0 } });
}

async function openHorse(page: Page) {
  await page.goto("/stayblz-data?tab=horses");
  await page.getByRole("button", { name: /Wheresthewire/ }).click();
  const dialog = page.getByRole("dialog", { name: "Wheresthewire" });
  await expect(dialog.getByRole("heading", { name: "Wheresthewire", level: 2 })).toBeVisible();
  return dialog;
}

test("the horse popup close control stays below the iPhone safe area, 44px, and closes on tap", async ({ page }) => {
  await mockPopup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await setSafeArea(page);
  const dialog = await openHorse(page);
  const close = dialog.getByRole("button", { name: "Close" });
  await expect(close).toBeVisible();

  const metrics = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:env(safe-area-inset-top);left:0;width:1px;height:1px;";
    document.body.appendChild(probe);
    const safeTop = probe.getBoundingClientRect().top;
    probe.remove();
    const button = document.querySelector(".hp-modal .modal-close");
    const box = button?.getBoundingClientRect();
    return {
      safeTop,
      top: box?.top ?? 0,
      width: box?.width ?? 0,
      height: box?.height ?? 0,
    };
  });
  expect(metrics.safeTop).toBeGreaterThanOrEqual(47);
  expect(metrics.top).toBeGreaterThanOrEqual(metrics.safeTop);
  const closeSize = await close.evaluate((node: HTMLElement) => ({ width: node.offsetWidth, height: node.offsetHeight }));
  expect(closeSize.width).toBeGreaterThanOrEqual(44);
  expect(closeSize.height).toBeGreaterThanOrEqual(44);

  await page.locator(".hp-modal").evaluate((node) => {
    node.scrollTop = 480;
  });
  await expect(close).toBeVisible();
  const afterScroll = await close.boundingBox();
  expect(afterScroll).toBeTruthy();
  expect(afterScroll!.y).toBeGreaterThanOrEqual(metrics.safeTop);
  expect(afterScroll!.y + afterScroll!.height).toBeLessThanOrEqual(844);

  await close.click();
  await expect(page.getByRole("dialog", { name: "Wheresthewire" })).toHaveCount(0);
});

test("the horse popup still closes from the backdrop and Escape", async ({ page }) => {
  await mockPopup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Wheresthewire" })).toHaveCount(0);

  await openHorse(page);
  await page.locator(".modal-overlay").click({ position: { x: 4, y: 4 } });
  await expect(page.getByRole("dialog", { name: "Wheresthewire" })).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [390, 768, 1280, 1440] as const) {
    test(`horse popup close is visible at ${width}px in ${theme} mode`, async ({ page }) => {
      await mockPopup(page, theme);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      if (width === 390) await setSafeArea(page);
      const dialog = await openHorse(page);
      const close = dialog.getByRole("button", { name: "Close" });
      await expect(close).toBeVisible();
      await page.locator(".hp-modal").evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
      const size = await close.evaluate((node: HTMLElement) => ({ width: node.offsetWidth, height: node.offsetHeight }));
      expect(size.width).toBeGreaterThanOrEqual(44);
      expect(size.height).toBeGreaterThanOrEqual(44);
      await saveShot(page, `horse-popup-close-${width}-${theme}.png`);
    });
  }
}

test("the horse popup close stays reachable after scrolling on a phone", async ({ page }) => {
  await mockPopup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await setSafeArea(page);
  const dialog = await openHorse(page);
  await page.locator(".hp-modal").evaluate((node) => {
    node.scrollTop = 480;
  });
  const close = dialog.getByRole("button", { name: "Close" });
  await expect(close).toBeVisible();
  await saveShot(page, "horse-popup-close-390-scrolled.png");
});
