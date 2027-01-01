import { expect, test, type Page } from "@playwright/test";

// Jason (iPhone, Jan 1, 2027 8:53 AM MT): the Overview bottom tab bar floated about 57% down the
// screen with page content below it, and the header was gone. Same bug as #494 and #501.
// The bar must stay docked at the bottom of the viewport: at load, after scrolling, and after the
// Menu sheet opens and closes. The last test recreates the iPhone trap (fixed bars anchored to a
// box that scrolls with the page) and checks the bars are still put back at the bottom.

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "jason",
  displayName: "Jason Berry",
  role: "member",
  email: "jason@example.test",
  emailVerified: true,
  preferences: { updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

async function mock(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.screenshot", "1");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    return json({});
  });
}

async function openDashboard(page: Page) {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.waitForSelector("body > .gx-tabbar", { timeout: 20_000 });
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

async function barState(page: Page) {
  return page.evaluate(() => {
    const bar = document.querySelector("body > .gx-tabbar")!.getBoundingClientRect();
    const header = document.querySelector(".gx-header")?.getBoundingClientRect();
    const orb = document.querySelector("body > .ai-orb.ai-ask")?.getBoundingClientRect();
    return {
      scrollY: Math.round(window.scrollY),
      innerHeight: window.innerHeight,
      barBottom: Math.round(bar.bottom),
      barTop: Math.round(bar.top),
      headerTop: header ? Math.round(header.top) : null,
      orbBottom: orb ? Math.round(orb.bottom) : null,
      parent: document.querySelector(".gx-tabbar")?.parentElement?.tagName,
      barShift: (document.querySelector("body > .gx-tabbar") as HTMLElement | null)?.dataset.pinShift ?? "",
      barTransform: (document.querySelector("body > .gx-tabbar") as HTMLElement | null)?.style.transform ?? "",
    };
  });
}

async function expectDocked(page: Page, label: string) {
  await expect
    .poll(async () => {
      const s = await barState(page);
      return s.innerHeight - s.barBottom;
    }, { message: `${label}: tab bar bottom within 40px of the viewport bottom`, timeout: 5_000 })
    .toBeLessThanOrEqual(40);
  const s = await barState(page);
  expect(s.parent, `${label}: tab bar is portalled to body`).toBe("BODY");
  expect(s.barBottom, `${label}: tab bar not below the viewport`).toBeLessThanOrEqual(s.innerHeight + 1);
  expect(s.barTop, `${label}: tab bar never mid-screen`).toBeGreaterThan(s.innerHeight * 0.7);
  return s;
}

async function expectNoPinShift(page: Page, label: string) {
  const s = await barState(page);
  expect(s.barShift, `${label}: pin stays idle when the bar is already docked`).toBe("");
  expect(s.barTransform, `${label}: no transform on a correctly placed bar`).toBe("");
}

test.use({ viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });

test("phone tab bar stays docked on Overview at load, after scrolling, and after the Menu sheet", async ({ page }) => {
  test.setTimeout(90_000);
  await openDashboard(page);
  await expectDocked(page, "load");
  await expectNoPinShift(page, "load");

  for (const y of [400, 1200, 2400]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(400);
    await expectDocked(page, `scrolled to ${y}`);
    await expectNoPinShift(page, `scrolled to ${y}`);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);

  await page.locator("body > .gx-tabbar button", { hasText: "Menu" }).evaluate((el) => (el as HTMLElement).click());
  await expect(page.locator(".modal-drawer")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".modal-drawer")).toHaveCount(0);
  await page.waitForTimeout(400);
  await expectDocked(page, "after Menu closed");
  const overflow = await page.evaluate(() => ({
    html: document.documentElement.style.overflow,
    body: document.body.style.overflow,
  }));
  expect(overflow.html, "html scroll lock cleared after Menu closed").toBe("");
  expect(overflow.body, "body scroll lock cleared after Menu closed").toBe("");

  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(400);
  await expectDocked(page, "scrolled after Menu closed");
});

test("phone tab bar and header are put back when fixed bars ride up with the page", async ({ page }) => {
  test.setTimeout(90_000);
  await openDashboard(page);
  // Makes position:fixed resolve against the document instead of the viewport, so the bars sit at the
  // bottom of the page and ride up as it scrolls: the same symptom iPhone Safari shows.
  await page.addStyleTag({ content: "html { transform: translateZ(0); }" });
  for (const y of [0, 300, 900]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(600);
    const s = await expectDocked(page, `trapped, scrolled to ${y}`);
    if (y > 0 && s.headerTop !== null) {
      expect(s.headerTop, `trapped, scrolled to ${y}: header stays on screen`).toBeGreaterThanOrEqual(-1);
    }
    if (s.orbBottom !== null) {
      expect(s.orbBottom, `trapped, scrolled to ${y}: orb stays above the tab bar`).toBeLessThanOrEqual(s.barTop - 4);
    }
  }
});

test("pin does not run on desktop and does not shift the bar while the keyboard is open", async ({ page }) => {
  test.setTimeout(90_000);
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await page.waitForSelector(".gx-shell", { timeout: 20_000 });
  await page.waitForTimeout(800);
  await expect(page.locator(".gx-tabbar")).toBeHidden();
  const desktopShift = await page.evaluate(() => {
    const bar = document.querySelector(".gx-tabbar") as HTMLElement | null;
    const header = document.querySelector(".gx-header") as HTMLElement | null;
    return {
      barShift: bar?.dataset.pinShift ?? "",
      barTransform: bar?.style.transform ?? "",
      headerShift: header?.dataset.pinShift ?? "",
      headerTransform: header?.style.transform ?? "",
    };
  });
  expect(desktopShift.barShift, "desktop tab bar is not shifted").toBe("");
  expect(desktopShift.barTransform, "desktop tab bar has no pin transform").toBe("");
  expect(desktopShift.headerShift, "desktop header is not shifted").toBe("");
  expect(desktopShift.headerTransform, "desktop header has no pin transform").toBe("");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.waitForSelector("body > .gx-tabbar", { timeout: 20_000 });
  await page.waitForTimeout(800);
  await expectDocked(page, "phone before keyboard");
  await expectNoPinShift(page, "phone before keyboard");

  await page.evaluate(() => {
    document.documentElement.classList.add("kb-open");
  });
  await page.waitForTimeout(200);
  await expect(page.locator("body > .gx-tabbar")).toBeHidden();
  const keyboard = await page.evaluate(() => {
    const bar = document.querySelector("body > .gx-tabbar") as HTMLElement | null;
    return {
      hidden: !bar || getComputedStyle(bar).display === "none",
      barShift: bar?.dataset.pinShift ?? "",
      barTransform: bar?.style.transform ?? "",
    };
  });
  expect(keyboard.hidden, "tab bar hides while the keyboard is open").toBe(true);
  expect(keyboard.barShift, "keyboard open: pin does not shift the tab bar").toBe("");
  expect(keyboard.barTransform, "keyboard open: tab bar has no pin transform").toBe("");
});
