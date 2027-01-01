import { chromium, webkit, expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// iPhone Safari (Entries & Results): the Menu drawer and its scrim stopped around
// MY BARN, leaving the page and the Stayblz AI orb showing. The overlay was sized
// from --vvh even with the keyboard down. Every API is mocked.

const USER = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  username: "member",
  displayName: "Racing Member",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

const shots = "/opt/cursor/artifacts";

async function mockMember(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: USER, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ nominationsCalendar: true, stayblzAi: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: USER.id, name: "Test stable", role: "owner" }] });
    if (path === "/api/ai/status") return json({ available: true, complimentary: false });
    if (path.startsWith("/api/messages/unread")) {
      return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    }
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return json({ from: "2026-12-28", to: "2026-12-30", partial: false, meetings: [] });
    }
    if (path.startsWith("/api/public/racing/")) return json({ days: [] });
    return json({});
  });
}

async function openMenu(page: Page, path: string) {
  await page.goto(path);
  await page.waitForSelector(".gx-shell", { timeout: 20_000 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "Navigation" });
  await expect(menu.getByRole("heading", { name: "Menu" })).toBeVisible();
  return menu;
}

async function measureMenu(page: Page) {
  return page.evaluate(() => {
    const overlay = document.querySelector(".modal-overlay:has(> .modal-drawer)");
    const drawer = document.querySelector(".modal.modal-drawer");
    const orb = document.querySelector(".ai-orb, .ai-ask");
    const box = (el: Element | null) => {
      if (!(el instanceof HTMLElement)) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, height: r.height, parent: el.parentElement?.tagName ?? null };
    };
    return {
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overlay: box(overlay),
      drawer: box(drawer),
      overlayParent: overlay?.parentElement?.tagName ?? null,
      orbHidden: !orb || getComputedStyle(orb).display === "none" || (orb as HTMLElement).getClientRects().length === 0,
      bodyOverflow: getComputedStyle(document.body).overflowY,
    };
  });
}

async function assertFullMenu(page: Page, width: number, height: number, label: string) {
  const m = await measureMenu(page);
  expect(m.overlay, `${label} overlay`).not.toBeNull();
  expect(m.drawer, `${label} drawer`).not.toBeNull();
  expect(m.overlayParent, `${label} overlay parent`).toBe("BODY");
  expect(m.overlay!.top, `${label} overlay top`).toBeLessThanOrEqual(1);
  expect(m.overlay!.bottom, `${label} overlay bottom`).toBeGreaterThanOrEqual(m.innerHeight - 1);
  expect(m.drawer!.top, `${label} drawer top`).toBeLessThanOrEqual(1);
  expect(m.drawer!.bottom, `${label} drawer bottom`).toBeGreaterThanOrEqual(m.innerHeight - 1);
  expect(m.orbHidden, `${label} orb hidden while Menu is open`).toBe(true);
  expect(m.bodyOverflow, `${label} body scroll locked`).toBe("hidden");
  expect(m.scrollWidth, `${label} horizontal overflow`).toBeLessThanOrEqual(width + 1);
  expect(height).toBe(m.innerHeight);
}

async function assertBelowBarnReachable(page: Page) {
  const menu = page.getByRole("dialog", { name: "Navigation" });
  await expect(menu.getByText("MY BARN", { exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: /horses/i }).first()).toBeAttached();
  await menu.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(menu.getByRole("link", { name: "Marketplace" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Log out" })).toBeInViewport();
}

async function withBrowser(
  browserType: typeof chromium | typeof webkit,
  name: string,
  run: (page: Page, browser: Browser) => Promise<void>,
) {
  const browser = await browserType.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await run(page, browser);
  } finally {
    await browser.close();
  }
  void name;
}

test("phone Menu covers the viewport on /entries in Chromium and WebKit", async () => {
  test.setTimeout(90_000);
  for (const [browserType, name] of [[chromium, "chromium"], [webkit, "webkit"]] as const) {
    await withBrowser(browserType, name, async (page) => {
      await mockMember(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await openMenu(page, "/entries");
      await assertFullMenu(page, 390, 844, `${name} /entries`);
      await assertBelowBarnReachable(page);
    });
  }
});

test("phone Menu on Entries & Results stays full height even if --vvh is short", async ({ page }) => {
  await mockMember(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openMenu(page, "/stayblz-data");
  await page.evaluate(() => {
    document.documentElement.style.setProperty("--vvh", "506px");
    document.documentElement.style.setProperty("--vv-offset", "0px");
  });
  await assertFullMenu(page, 390, 844, "short --vvh");
  await assertBelowBarnReachable(page);
});

test("Menu open and closed pages do not overflow at 390, 768, 1280, and 1440", async ({ page }) => {
  await mockMember(page);
  for (const [width, height] of [[390, 844], [768, 1024], [1280, 800], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/entries");
    await page.waitForSelector(".gx-shell", { timeout: 20_000 });
    const closed = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(closed, `${width} closed overflow`).toBeLessThanOrEqual(width + 1);
    if (width <= 900) {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
      await assertFullMenu(page, width, height, `${width} /entries`);
      await page.keyboard.press("Escape");
    } else {
      await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toBeVisible();
    }
  }
});

test("capture Menu screenshots for review", async ({ page }) => {
  mkdirSync(shots, { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    await mockMember(page, theme);
    await page.setViewportSize({ width: 390, height: 844 });
    await openMenu(page, "/stayblz-data");
    await page.screenshot({ path: `${shots}/menu-entries-390-${theme}.png`, animations: "disabled" });
    await page.keyboard.press("Escape");
  }
  await mockMember(page, "light");
  for (const [width, height] of [[768, 1024], [1280, 800], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/stayblz-data");
    await page.waitForSelector(".gx-shell", { timeout: 20_000 });
    if (width <= 900) {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
    }
    await page.screenshot({ path: `${shots}/menu-entries-${width}.png`, animations: "disabled" });
  }
});
