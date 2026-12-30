import { test, expect, type Page } from "@playwright/test";

// SB-121: signed-out public pages share the sticky PublicHeader. At about 500px, scrolling used to
// draw page text through that header because it stayed background: none. SB-119 only covered /faq.

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/**", (route) =>
    route.fulfill({ status: 401, json: { error: "Not signed in." } }),
  );
  await page.route("**/api/updates**", (route) => route.fulfill({ json: { updates: [], posts: [] } }));
  await page.route("**/api/status**", (route) => route.fulfill({ json: { ok: true, services: [] } }));
  await page.route("**/api/health**", (route) => route.fulfill({ json: { ok: true } }));
});

async function openPublic(page: Page, path: string, theme: "light" | "dark") {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem("stayblz.theme", t);
    } catch {
      /* storage unavailable */
    }
  }, theme);
  await page.setViewportSize({ width: 500, height: 640 });
  await page.goto(path);
  await expect(page.locator(".ld-header.pg-header")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

async function headerState(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector(".ld-header.pg-header");
    if (!header) return null;
    const style = getComputedStyle(header);
    const color = style.backgroundColor;
    const match = color.match(/rgba?\(([^)]+)\)/);
    const parts = match ? match[1].split(/[,\s/]+/).filter(Boolean) : [];
    const alpha = !match ? (color === "transparent" ? 0 : 1) : parts.length > 3 ? Number(parts[3]) : 1;
    const box = header.getBoundingClientRect();
    const hit = document.elementFromPoint(innerWidth / 2, box.top + box.height / 2);
    return {
      alpha,
      color,
      top: box.top,
      hitHeader: !!hit?.closest(".ld-header.pg-header"),
    };
  });
}

const routes = [
  { path: "/messages", heading: "Join a private conversation" },
  { path: "/stables", heading: "Join your stable" },
  { path: "/updates", heading: "Updates" },
  { path: "/status", heading: "Is Stayblz working?" },
  { path: "/faq", heading: /questions/i },
];

for (const theme of ["light", "dark"] as const) {
  for (const route of routes) {
    test(`SB-121: scrolled ${route.path} at 500px keeps an opaque public header (${theme})`, async ({ page }) => {
      await openPublic(page, route.path, theme);
      await expect(page.getByRole("heading", { name: route.heading }).first()).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 480));
      await page.waitForTimeout(200);
      const header = await headerState(page);
      expect(header, "public header").not.toBeNull();
      expect(header!.alpha, `header background ${header!.color}`).toBe(1);
      expect(header!.top).toBe(0);
      expect(header!.hitHeader).toBe(true);
    });
  }
}
