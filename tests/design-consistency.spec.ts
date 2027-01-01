import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace } from "./workspace-fixture";

// Design pass 2026-12-17 ("Fix phone usability more"): pages built on the retired workspace look drew their headings
// at weight 400 next to the bold glass pages, the Past performances start card lost its dark background (cream text
// on a light card), stacked Follow / View profile buttons were squashed to 21px on phones, the stable's section links
// were 15px tall, My racing named the open section twice, and the Overview cut the last letter off "Welcome back, Member".

const me = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "me@example.test",
  displayName: "Member User",
  role: "member",
  email: "me@example.test",
  profile: { firstName: "Member", lastName: "User" },
};
const person = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Alex Trainer",
  headline: "Owner · North Barn",
  me: false,
  horses: 1,
  starts: 4,
  wins: 1,
  earningsCents: 8_640_000,
  followers: 12,
  followingCount: 3,
  posts: 2,
  isFollowing: false,
  followsYou: false,
};

async function signedIn(page: Page, theme: "light" | "dark" = "light") {
  await mockWorkspace(page);
  await page.addInitScript((t) => {
    localStorage.setItem("stayblz.token", "browser-test-token");
    localStorage.setItem("stayblz.theme", t);
  }, theme);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: me, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { pps: true } });
    if (path.startsWith("/api/workspaces")) return route.fallback();
    if (path === "/api/community/people") return route.fulfill({ json: { people: [person], page: 1, hasNext: false } });
    return route.fulfill({ json: {} });
  });
}

/** Headings in the page (not the menu or header) drawn thinner than semi-bold. */
const thinHeadings = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".gx-page h1, .gx-page h2, .gx-page h3")]
      .filter((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return s.display !== "none" && r.width > 2 && parseFloat(s.fontSize) >= 17 && Number(s.fontWeight) < 600;
      })
      .map((el) => `${el.tagName} "${(el.textContent || "").trim().slice(0, 30)}"`),
  );

for (const theme of ["light", "dark"] as const) {
  test(`stable, team, My racing and PP headings match the rest of the app (${theme})`, async ({ page }) => {
    test.setTimeout(90_000);
    await signedIn(page, theme);
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const path of ["/workspace", "/workspace/virtual", "/stables", "/my-racing", "/pps"]) {
      await page.goto(path);
      await expect(page.locator(".gx-page h1").first()).toBeVisible();
      await page.waitForTimeout(300);
      expect(await thinHeadings(page), `${path} has thin headings`).toEqual([]);
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`the Past performances start card is readable (${theme})`, async ({ page }) => {
    await signedIn(page, theme);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/pps");
    const heading = page.locator(".pp-start h2");
    await expect(heading).toHaveText("Find a report for your race day.");
    // Text against the page behind the card: dark text in light, light text in dark (the bug drew cream on light).
    const lum = await heading.evaluate((el) => {
      const [r, g, b] = getComputedStyle(el).color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number);
      const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    });
    if (theme === "light") expect(lum, "heading should be dark ink").toBeLessThan(0.1);
    else expect(lum, "heading should be light ink").toBeGreaterThan(0.6);
    const link = page.getByRole("link", { name: /Compare the options/ }).first();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  });
}

test("phone: member card buttons are finger-sized and the stable page never scrolls sideways", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto("/community?tab=members");
  const follow = page.locator(".cm-person-actions").first().getByRole("button", { name: "Follow" });
  await expect(follow).toBeVisible();
  for (const control of [follow, page.locator(".cm-person-actions").first().getByRole("link", { name: /View profile/ })]) {
    expect((await control.boundingBox())!.height, "member card button height").toBeGreaterThanOrEqual(40);
  }

  // (The section-link row this checked was removed by the 2026-12-17 workspace redesign.)
  await page.goto("/workspace");
  await expect(page.locator(".gx-page h1").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

test("My racing names the open section once", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  // Following moved into the Virtual Stayblz tab on 2026-12-17; the Notes tab still has a panel header + its own intro.
  await page.goto("/my-racing?tab=notes");
  await expect(page.locator("#mrg-panel-title")).toHaveText("My notes");
  await expect(page.locator(".mrg-panel").getByRole("heading", { name: "My notes", exact: true })).toHaveCount(1);
  await expect(page.locator(".mrg-panel .mr-intro p").first()).toBeVisible();
});

test("the Overview welcome keeps the whole first name", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  const name = page.locator(".gd-welcome .gd-gradient-text");
  await expect(name).toHaveText("Member");
  // The gradient is painted inside the box: the box must reach past the last letter.
  const room = await name.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return el.getBoundingClientRect().right - range.getBoundingClientRect().right;
  });
  expect(room).toBeGreaterThanOrEqual(1);
});
