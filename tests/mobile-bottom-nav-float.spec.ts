import { chromium, webkit, expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { mockWorkspace } from "./workspace-fixture";

// Jason (iPhone Safari, 28 Dec 2026): on Stakes / Nominations the bottom tab bar and Stayblz AI orb
// still floated mid-screen after #494, and the orb sat on the Menu tab. The bars are now portalled
// to <body> so iPhone cannot pin position:fixed to the grid shell. Every API is mocked.

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const shots = "/opt/cursor/artifacts";

type Box = { x: number; y: number; width: number; height: number };

function overlaps(a: Box, b: Box) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function mockMember(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await mockWorkspace(page);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({
        json: {
          user: {
            id: USER,
            username: "member",
            displayName: "Racing Member",
            role: "member",
            platformRole: "member",
            emailVerified: true,
            preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
          },
          passSeconds: 3600,
        },
      });
    }
    if (path === "/api/features") return route.fulfill({ json: { nominationsCalendar: true, stayblzAi: true } });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: false } });
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") {
      return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } });
    }
    if (path.startsWith("/api/messages/unread")) return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path.startsWith("/api/updates")) return route.fulfill({ json: { updates: [] } });
    if (path === "/api/community/me") return route.fulfill({ json: { person: { id: USER, name: "Racing Member" }, settings: {} } });
    if (path === `/api/community/people/${USER}/horses`) return route.fulfill({ json: { horses: [], restricted: false } });
    if (path === "/api/nominations/filters") {
      return route.fulfill({
        json: {
          states: [
            { state: "ND", count: 2 },
            { state: "OK", count: 43 },
            { state: "WA", count: 2 },
            { state: "WY", count: 30 },
            { state: "AZ", count: 8 },
          ],
          tracks: [{ slug: "turf-paradise", name: "Turf Paradise Race Course", state: "AZ", count: 8 }],
          unmapped: [],
          unsetBreed: 0,
        },
      });
    }
    if (path === "/api/nominations/my-schedule") return route.fulfill({ json: { items: [] } });
    if (path === "/api/nominations/reminders") return route.fulfill({ json: { enabled: true, daysBefore: [14, 7, 1] } });
    if (path === "/api/nominations/races") {
      const races = Array.from({ length: 18 }, (_, i) => ({
        id: `az-${i}`,
        name: `Turf Paradise Stake ${i + 1}`,
        year: 2027,
        breed: "quarter_horse",
        state: "AZ",
        grade: "",
        sexes: [],
        purseAddedCents: 5000000,
        eligibility: { breed: "quarter_horse", sexes: [] },
        track: { id: "tp", name: "Turf Paradise Race Course", slug: "turf-paradise", state: "AZ" },
        nextDeadline: { id: `d-${i}`, kind: "original_nomination", label: "Original nomination", dueOn: "2027-01-09", amountCents: 50000 },
      }));
      return route.fulfill({ json: { total: races.length, races, items: [] } });
    }
    return route.fulfill({ status: 200, json: {} });
  });
}

async function measure(page: Page) {
  return page.evaluate(() => {
    const bar = document.querySelector(".gx-tabbar")?.getBoundingClientRect();
    const orb = document.querySelector(".ai-orb")?.getBoundingClientRect();
    const menu = [...document.querySelectorAll(".gx-tab")].find((el) => (el.textContent ?? "").includes("Menu"))?.getBoundingClientRect();
    return {
      scrollY: Math.round(window.scrollY),
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
      bar: bar ? { x: bar.x, y: bar.y, width: bar.width, height: bar.height, top: bar.top, bottom: bar.bottom } : null,
      orb: orb ? { x: orb.x, y: orb.y, width: orb.width, height: orb.height, top: orb.top, bottom: orb.bottom } : null,
      menu: menu ? { x: menu.x, y: menu.y, width: menu.width, height: menu.height } : null,
      barParent: document.querySelector(".gx-tabbar")?.parentElement?.tagName ?? null,
      orbParent: document.querySelector(".ai-orb")?.parentElement?.tagName ?? null,
    };
  });
}

async function assertPinned(page: Page, width: number, height: number, label: string) {
  const m = await measure(page);
  expect(m.scrollWidth, `${label} horizontal overflow`).toBeLessThanOrEqual(width + 1);
  if (width <= 900) {
    expect(m.bar, `${label} tab bar`).not.toBeNull();
    expect(m.barParent, `${label} tab bar parent`).toBe("BODY");
    expect(Math.round(m.bar!.bottom), `${label} tab bar bottom`).toBeLessThanOrEqual(height);
    expect(Math.round(m.bar!.bottom), `${label} tab bar stays at the viewport bottom`).toBeGreaterThanOrEqual(height - 48);
    expect(Math.round(m.bar!.top), `${label} tab bar never mid-screen`).toBeGreaterThan(height * 0.7);
    if (m.orb) {
      expect(m.orbParent, `${label} orb parent`).toBe("BODY");
      expect(overlaps(m.orb, m.bar!), `${label} orb intersects tab bar`).toBe(false);
      if (m.menu) expect(overlaps(m.orb, m.menu), `${label} orb intersects Menu`).toBe(false);
      expect(m.orb.bottom, `${label} orb sits above the tab bar`).toBeLessThanOrEqual(m.bar!.top - 8);
    }
  } else {
    await expect(page.locator(".gx-tabbar")).toBeHidden();
    await expect(page.locator(".gx-sidebar")).toBeVisible();
  }
}

async function openTall(page: Page, path: string) {
  await page.goto(path);
  await page.waitForSelector(".gx-shell", { timeout: 20_000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const main = document.querySelector(".gx-content") ?? document.body;
    if (!document.querySelector("[data-test-spacer]")) {
      const spacer = document.createElement("div");
      spacer.setAttribute("data-test-spacer", "");
      spacer.style.height = "2400px";
      main.appendChild(spacer);
    }
  });
}

const phoneViews = [
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
] as const;
const desktopViews = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
] as const;
const tallPages = [
  { path: "/nominations?tab=shop&breed=quarter_horse", name: "stakes" },
  { path: "/dashboard", name: "overview" },
  { path: "/stayblz-data", name: "entries" },
  { path: "/claim-game", name: "claim-game" },
  { path: "/tv", name: "tv" },
  { path: "/community", name: "feeds" },
  { path: "/my-horses", name: "horses" },
] as const;

async function runEngine(engineName: "chromium" | "webkit", launch: () => Promise<Browser>) {
  const browser = await launch();
  try {
    for (const view of [...phoneViews, ...desktopViews]) {
      const page = await browser.newPage({ viewport: { width: view.width, height: view.height }, baseURL: "http://127.0.0.1:5178" });
      await mockMember(page);
      await openTall(page, "/nominations?tab=shop&breed=quarter_horse");
      const start = await measure(page);
      expect(start.scrollHeight, `${engineName} ${view.width} stakes is tall`).toBeGreaterThan(view.height + 800);
      const mid = Math.round((start.scrollHeight - view.height) / 2);
      for (const y of [0, mid, start.scrollHeight]) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForTimeout(120);
        await assertPinned(page, view.width, view.height, `${engineName} stakes ${view.width} @${y}`);
      }
      await page.close();
    }

    if (engineName === "chromium") {
      for (const route of tallPages) {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, baseURL: "http://127.0.0.1:5178" });
        await mockMember(page);
        await openTall(page, route.path);
        await page.evaluate(() => window.scrollTo(0, 900));
        await page.waitForTimeout(120);
        await assertPinned(page, 390, 844, `chromium ${route.name} mid`);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(120);
        await assertPinned(page, 390, 844, `chromium ${route.name} end`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

test("phone tab bar stays pinned and the AI orb clears Menu in Chromium and WebKit", async () => {
  test.setTimeout(180_000);
  await runEngine("chromium", () => chromium.launch());
  await runEngine("webkit", () => webkit.launch());
});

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
  await expect(page.locator(".gx-tabbar")).toBeVisible();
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
});

test("after screenshots of the pinned tab bar", async ({ browser }) => {
  test.setTimeout(120_000);
  mkdirSync(shots, { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    for (const view of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ]) {
      const page = await browser.newPage({ viewport: view, baseURL: "http://127.0.0.1:5178" });
      await mockMember(page, theme);
      await openTall(page, "/nominations?tab=shop&breed=quarter_horse");
      await page.evaluate(() => window.scrollTo(0, Math.min(900, document.documentElement.scrollHeight - window.innerHeight)));
      await page.waitForTimeout(200);
      await page.screenshot({ path: `${shots}/after-stakes-${theme}-${view.width}.png` });
      await page.close();
    }
  }
});
