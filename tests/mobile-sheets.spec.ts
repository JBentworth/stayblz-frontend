import { expect, test, type Page } from "@playwright/test";

const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJMZSUyMEFtYXpvbmlhIiwiYnJlZWQiOiIiLCJ0cmFpbmVyIjoiIiwic3RhcnRzIjpudWxsLCJ3aW5zIjpudWxsLCJwbGFjZXMiOm51bGwsImxvZyI6bnVsbH0";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "jason",
  displayName: "Jason Berry",
  role: "member",
  email: "jason@example.test",
  emailVerified: true,
  profile: { firstName: "Jason", lastName: "Berry", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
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
    if (path === "/api/features") {
      return json({ communityHorseProfile1223: "on", horsePageHistory1223: true, horseWatchGroups: true });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0, alerts: [], alertsUnread: 0 });
    if (path === `/api/public/horses/${ID}/share`) {
      return json({ id: ID, name: "Le Amazonia", source: "race_data", breed: "", trainer: "", starts: null, wins: null, code: "gallops" });
    }
    if (path === "/api/watch-groups") {
      return json({ groups: [{ id: "g1", name: "Pinhooking", ownerId: member.id, role: "owner", horseCount: 0, tagCount: 0 }] });
    }
    if (path.includes("/history") || path.endsWith("/profile")) {
      return json({
        name: "Le Amazonia",
        profile: {
          owner: null,
          trainer: null,
          sex: null,
          color: null,
          foaled: null,
          age: null,
          stateBred: null,
          country: null,
          breeder: null,
          jockey: null,
          sire: null,
          dam: null,
          damSire: null,
          sales: null,
          career: null,
          yearStats: [],
          surfaceSplits: [],
          distanceSplits: [{ label: "6f", starts: 1, wins: 0, places: 0, shows: 0 }],
          jockeys: [],
          workouts: [],
          pedigree: [],
        },
        races: [],
      });
    }
    return json({});
  });
}

test("add to group sheet is padded and formatted at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page);
  await page.goto(`/h/${ID}`);
  await page.getByRole("button", { name: "Add to group" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Le Amazonia to a group" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveClass(/gx-layer/);
  await expect(dialog.getByLabel("Target max claim price")).toHaveValue("$20,000");
  const pad = await dialog.locator(".wg-form").evaluate((node) => getComputedStyle(node).paddingLeft);
  expect(Number.parseFloat(pad)).toBeGreaterThanOrEqual(16);
  const add = dialog.getByRole("button", { name: "Add horse" });
  const box = await add.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  const radius = await add.evaluate((node) => getComputedStyle(node).borderRadius);
  expect(Number.parseFloat(radius)).toBeGreaterThanOrEqual(12);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "/opt/cursor/artifacts/add-to-group-after-390.png" });
});

test("horse profile is a full page with back, small avatar, and room above the tab bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page);
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Le Amazonia" })).toBeVisible();
  await expect(page.getByRole("button", { name: /back/i })).toBeVisible();
  const sheet = page.locator(".cm-horse-page");
  await expect(sheet).toBeVisible();
  const position = await sheet.evaluate((node) => getComputedStyle(node).position);
  expect(position).toBe("static");
  const avatar = page.locator(".ch-gallery-empty");
  await expect(avatar).toBeVisible();
  const avatarBox = await avatar.boundingBox();
  expect(avatarBox?.width ?? 999).toBeLessThanOrEqual(88);
  expect(avatarBox?.height ?? 999).toBeLessThanOrEqual(88);

  const stats = page.locator(".cm-big-stats");
  const orb = page.locator(".ai-orb").first();
  if (await orb.count()) {
    const statsBox = await stats.boundingBox();
    const orbBox = await orb.boundingBox();
    if (statsBox && orbBox) {
      const overlap = !(statsBox.x + statsBox.width <= orbBox.x || orbBox.x + orbBox.width <= statsBox.x || statsBox.y + statsBox.height <= orbBox.y || orbBox.y + orbBox.height <= statsBox.y);
      expect(overlap).toBe(false);
    }
  }

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "/opt/cursor/artifacts/horse-profile-after-390.png" });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const distance = page.getByRole("heading", { name: "Distance" });
  if (await distance.count()) {
    const distanceBox = await distance.boundingBox();
    const tab = page.locator(".gx-tabbar");
    const tabBox = await tab.boundingBox();
    if (distanceBox && tabBox) expect(distanceBox.y + distanceBox.height).toBeLessThanOrEqual(tabBox.y + 1);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "/opt/cursor/artifacts/horse-profile-after-bottom-390.png" });
});
