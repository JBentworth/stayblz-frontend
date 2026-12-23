import { test, expect, type Page } from "@playwright/test";
import { mockWorkspace } from "./workspace-fixture";

// The frame around every signed-in page (design/frame.css, 2026-12-22; guide docs/design.md): flat parts on the
// screen edges, hairlines between them, no blur, no glow, no gradients, labels in plain words.

async function signedIn(page: Page, theme: "light" | "dark") {
  await page.addInitScript((t) => localStorage.setItem("stayblz.theme", t), theme);
  await mockWorkspace(page);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "member", displayName: "Racing Member", role: "member" } } });
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
}

const flat = (el: Element) => {
  const s = getComputedStyle(el);
  return {
    blur: s.backdropFilter,
    image: s.backgroundImage,
    shadow: s.boxShadow,
    radius: s.borderTopLeftRadius,
  };
};

for (const theme of ["light", "dark"] as const) {
  test(`desktop frame is flat and sits on the edges (${theme})`, async ({ page }) => {
    await signedIn(page, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    const header = page.locator(".gx-header");
    await expect(header).toBeVisible();
    for (const part of [".gx-header", ".gx-sidebar"]) {
      const s = await page.locator(part).evaluate(flat);
      expect(s, part).toEqual({ blur: "none", image: "none", shadow: "none", radius: "0px" });
    }
    const box = await header.boundingBox();
    expect(box?.x).toBe(0);
    expect(box?.y).toBe(0);
    expect(box?.width).toBe(1440);
    await expect(page.locator(".gx-ambient")).toBeHidden();
    // Group labels are words, not spaced capitals.
    const group = await page.locator(".gx-nav-group").first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { transform: s.textTransform, spacing: s.letterSpacing };
    });
    expect(group.transform).toBe("none");
    expect(["0px", "normal"]).toContain(group.spacing);
    // The current page: a plain green bar, no glowing tile.
    const active = page.locator(".gx-sidebar .gx-nav-item.active").first();
    const icon = await active.locator(".gx-nav-icon").evaluate(flat);
    expect(icon.image).toBe("none");
    expect(icon.shadow).toBe("none");
  });
}

test("phone tab bar is flat, full width and on the bottom edge", async ({ page }) => {
  await signedIn(page, "light");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  const bar = page.getByRole("navigation", { name: "Quick navigation" });
  await expect(bar).toBeVisible();
  const s = await bar.evaluate(flat);
  expect(s).toEqual({ blur: "none", image: "none", shadow: "none", radius: "0px" });
  const box = await bar.boundingBox();
  expect(box?.x).toBe(0);
  expect(box?.width).toBe(390);
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(844);
  const activeIcon = await bar.locator(".gx-tab.active .gx-tab-icon").evaluate(flat);
  expect(activeIcon.image).toBe("none");
  // The phone menu is a solid panel (it was see-through once).
  await bar.getByRole("button", { name: /^Menu/ }).click();
  const menu = page.getByRole("dialog", { name: "Navigation" });
  await expect(menu).toBeVisible();
  const bg = await menu.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).toBe("rgb(255, 255, 255)");
});
