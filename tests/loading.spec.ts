import { expect, test, type Page } from "@playwright/test";

// The running-horse loader in the glass colours: one drawing (src/design/Runner.tsx) in two places.
//   page change  PageLoading, while a page's file downloads (frosted note in the corner, never a cover)
//   in a page    StayblzLoading, beside the words, inside the card that is waiting
// The first-open screen keeps the boss's crest splash (tests/public-pages.spec.ts covers it).

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "owner", communityRoles: ["owner"], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

async function signedIn(page: Page, hold: string[] = []) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (hold.includes(path)) return; // never answered: stays loading
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { uxPolish1222: true } });
    if (path === "/api/notifications/settings") return route.fulfill({ json: { settings: { enabled: true, promptedAt: "2099-01-01T00:00:00Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    return route.fulfill({ json: {} });
  });
}

test("a page change shows a small corner note, not a cover", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview.", exact: true })).toBeVisible();
  // Hold the Updates page's file so the page change has to wait.
  await page.route("**/src/pages/Updates.tsx*", () => {});
  await page.evaluate(() => {
    history.pushState({}, "", "/updates");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  // The wrapper takes no room (it only places the note), so the note itself is what shows.
  await expect(page.getByRole("status", { name: "Loading" })).toHaveClass(/is-corner/);
  const note = page.locator(".sb-startup.is-corner .sb-startup-content");
  await expect(note).toBeVisible();
  await expect(note.locator(".sb-runner")).toBeVisible();
  await expect(note.locator(".sb-startup-name")).toHaveText("STAYBLZ.");
  // Frosted glass, like the rest of the app.
  expect(await note.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");
  const box = await note.boundingBox();
  expect(box).not.toBeNull();
  // Small, and in the bottom-right corner.
  expect(box!.width).toBeLessThan(360);
  expect(box!.height).toBeLessThan(120);
  // Beside the Stayblz AI orb, which keeps the very corner.
  expect(box!.x + box!.width).toBeGreaterThan(1280 - 100);
  expect(box!.y + box!.height).toBeGreaterThan(900 - 120);
  // The app frame stays usable underneath.
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});

test("waiting inside a page shows the runner in place, and it holds still for reduced motion", async ({ page }) => {
  await signedIn(page, ["/api/my-racing/race-watch"]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const inline = page.locator(".gd-spot-card .sb-startup.is-inline");
  await expect(inline).toBeVisible();
  await expect(inline).toHaveAttribute("aria-label", "Checking entries…");
  await expect(inline).toHaveCSS("position", "relative");
  const box = await inline.boundingBox();
  expect(box!.height).toBeLessThan(100);
  await expect(inline.locator(".sb-run-horse")).toHaveCSS("animation-name", "sb-run-body");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(inline.locator(".sb-run-horse")).toHaveCSS("animation-name", "none");
  await expect(inline.locator(".sb-run-l1")).toHaveCSS("animation-name", "none");
});

test("going back to Overview reuses the race data instead of loading it again", async ({ page }) => {
  await signedIn(page);
  let overviewCalls = 0;
  let holdOverview = false;
  await page.route("**/api/stayblz-data/formfav/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/status")) return route.fulfill({ json: { enabled: true } });
    if (path.endsWith("/overview")) {
      overviewCalls += 1;
      if (holdOverview) return; // the refresh never answers
      return route.fulfill({ json: { enabled: true, building: false, updatedAt: null, tracks: [], upcoming: [], results: [], leaders: { horses: [], jockeys: [], trainers: [] }, stakes: [] } });
    }
    return route.fulfill({ json: {} });
  });
  const go = (path: string) =>
    page.evaluate((to) => {
      history.pushState({}, "", to);
      dispatchEvent(new PopStateEvent("popstate"));
    }, path);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const stage = page.locator(".gd-stage .gd-spot");
  await expect(stage).toContainText("No upcoming race is listed yet");
  await go("/account");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  holdOverview = true;
  const before = overviewCalls;
  await go("/dashboard");
  // The answer from the first visit shows at once while a fresh one is asked for in the background.
  await expect(stage).toContainText("No upcoming race is listed yet");
  await expect(page.getByText("Loading race data…")).toHaveCount(0);
  await expect.poll(() => overviewCalls).toBeGreaterThan(before);
});
