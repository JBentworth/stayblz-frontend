import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ARTIFACTS = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Jason Berry",
  role: "member",
  email: "jason@example.test",
  emailVerified: true,
  profile: { firstName: "Jason", lastName: "Berry", racingRole: "trainer" },
};

async function mock(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    if (!localStorage.getItem("stayblz.context.11111111-1111-4111-8111-111111111111")) {
      localStorage.setItem("stayblz.context.11111111-1111-4111-8111-111111111111", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    }
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ nominationsCalendar: true, reproduction: true });
    if (path === "/api/workspaces") {
      return json({
        stables: [
          { id: STABLE, name: "Supreme Q Racing", role: "owner" },
          { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Canales Racing Stayblz", role: "owner" },
          { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Jason Hall / Supreme Q Racing", role: "member" },
        ],
      });
    }
    if (path === "/api/inventory") return json({ items: [{ id: "barn-horse", horseName: "Barn Star", breed: "TB", age: 4, sex: "Mare", status: "Active", stable: "Supreme Q Racing" }] });
    if (path === "/api/my-horses" || path === "/api/horses") return json({ horses: [{ id: "mine-1", name: "Personal Star" }] });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    return json({});
  });
}

async function openNav(page: Page) {
  const width = page.viewportSize()?.width ?? 1280;
  if (width < 900) {
    const drawer = page.getByRole("dialog", { name: "Navigation" });
    if (!(await drawer.isVisible().catch(() => false))) {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
  }
}

async function choose(page: Page, name: string) {
  await openNav(page);
  await page.getByRole("button", { name: /Current context/ }).click();
  const menu = page.getByRole("listbox", { name: "Personal, business, and partnerships" });
  await expect(menu).toBeVisible();
  await menu.getByRole("option", { name, exact: true }).click();
  await expect(menu).toHaveCount(0);
}

test("Personal stays selected from Barn horses and survives reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/inventory");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(page.getByRole("button", { name: /Current context, Supreme Q Racing/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Barn horses", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "My horses", exact: true })).toHaveAttribute("href", "/account/horses");

  await choose(page, "Personal");
  await expect(page).toHaveURL(/\/account\/horses$/);
  await expect(page.getByRole("button", { name: /Current context, Personal/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "My horses", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Barn horses" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Barn office" })).toHaveCount(0);

  await page.reload();
  await expect(page).toHaveURL(/\/account\/horses$/);
  await expect(page.getByRole("button", { name: /Current context, Personal/ })).toBeVisible();

  await choose(page, "Supreme Q Racing");
  await expect(page).toHaveURL(/\/inventory$/);
  await expect(page.getByRole("button", { name: /Current context, Supreme Q Racing/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Barn horses", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Barn office", exact: true })).toBeVisible();
  expect(errors.filter((text) => !/Failed to load resource|GSI_LOGGER|net::ERR/.test(text))).toEqual([]);
});

test("Business to Personal to Business is clean at 390 and 1280", async ({ page }) => {
  test.setTimeout(90000);
  await mock(page);
  for (const width of [390, 1280] as const) {
    mkdirSync(ARTIFACTS, { recursive: true });
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/dashboard");
    await openNav(page);
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "Barn horses", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "My horses", exact: true })).toBeVisible();
    await page.screenshot({ path: `${ARTIFACTS}/nav-barn-${width}.png` });

    await openNav(page);
    await page.getByRole("button", { name: /Current context/ }).click();
    const menu = page.getByRole("listbox", { name: "Personal, business, and partnerships" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("option", { name: "Supreme Q Racing", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(menu.getByText("Jason Hall / Supreme Q Racing")).toBeVisible();
    const box = await menu.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThanOrEqual((width === 390 ? 844 : 900) + 1);
    await page.screenshot({ path: `${ARTIFACTS}/switcher-open-${width}.png` });
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    await choose(page, "Personal");
    await openNav(page);
    await expect(page.getByRole("button", { name: /Current context, Personal/ })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My horses", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Barn horses" })).toHaveCount(0);
    await page.screenshot({ path: `${ARTIFACTS}/nav-personal-${width}.png` });

    await choose(page, "Supreme Q Racing");
    await openNav(page);
    await expect(page.getByRole("button", { name: /Current context, Supreme Q Racing/ })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Barn horses", exact: true })).toBeVisible();
  }
});

test("the switcher closes on an outside click", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Current context/ }).click();
  const menu = page.getByRole("listbox", { name: "Personal, business, and partnerships" });
  await expect(menu).toBeVisible();
  await page.locator(".gx-header").click({ position: { x: 20, y: 20 } });
  await expect(menu).toHaveCount(0);
});
