import { test, expect, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "h0000001-0000-4000-8000-000000000000";
const OTHER = "h0000002-0000-4000-8000-000000000000";
const TRAINER = "p0000009-0000-4000-8000-000000000000";
const RACE = "a0000001-0000-4000-8000-000000000000";

const member = {
  id: ME,
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User" },
  preferences: { updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

function start(extra: Record<string, unknown> = {}) {
  return {
    runnerId: "r1", raceId: RACE, dayId: "d1", date: "2099-06-08", track: "Fixture Downs", trackCode: "FX", race: 3,
    raceName: "", type: "maiden", grade: null, status: "scheduled", distance: "6 f", surface: "dirt",
    horse: { id: HORSE, name: "Shared Star" }, jockey: null, trainer: null, owner: null, program: "1",
    scratched: false, finish: null, lengths: null, odds: null, earnings: null, field: 8, ...extra,
  };
}

const shared = {
  id: "v-shared", source: "racing", communityHorseId: null, racingHorseId: HORSE, name: "Shared Star",
  breed: "Thoroughbred", sex: "filly", foaledYear: 2022, color: "", sire: "Fixture Sire", dam: "Fixture Dam",
  trainer: "Tess Trainer", ownerName: "", location: "", notes: "", addedBy: ME, canRemove: true, formfav: null,
  createdAt: "", updatedAt: "", counts: { workouts: 0, races: 1, sales: 0, notes: 0 }, lastEntry: null, live: null, race: null,
};
const hand = {
  ...shared, id: "v-hand", source: "manual", racingHorseId: null, name: "Hand Typed", sire: "", dam: "", trainer: "",
  counts: { workouts: 0, races: 0, sales: 0, notes: 0 },
};

async function mock(page: Page) {
  const posts: unknown[] = [];
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/notifications/settings") return route.fulfill({ json: { settings: { enabled: true, devices: 0 }, push: { available: false, publicKey: null } } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/my-racing/virtual" && req.method() === "GET") return route.fulfill({ json: { horses: [shared, hand], limit: 300 } });
    if (path === "/api/my-racing/follows" && req.method() === "POST") {
      posts.push(req.postDataJSON());
      return route.fulfill({ json: { state: { horse: false, family: false, person: false, relatives: 0, total: 0 } } });
    }
    if (path === "/api/my-racing/follows") {
      return route.fulfill({
        json: {
          follows: [
            { id: "f1", kind: "horse", since: "2099-01-01", horse: { id: HORSE, name: "Shared Star", country: "", foaled: 2022, sex: "filly", sire: "Fixture Sire", dam: "Fixture Dam", breed: "thoroughbred" }, person: null, relatives: null, next: start(), last: null },
            { id: "f-only", kind: "horse", since: "2099-01-01", horse: { id: OTHER, name: "Only Followed", country: "", foaled: 2021, sex: "colt", sire: "Only Sire", dam: "Only Dam", breed: "thoroughbred" }, person: null, relatives: null, next: null, last: start({ status: "official", finish: 1, horse: { id: OTHER, name: "Only Followed" } }) },
            { id: "f2", kind: "family", since: "2099-01-01", horse: { id: HORSE, name: "Shared Star", country: "", foaled: 2022, sex: "filly", sire: "Fixture Sire", dam: "Fixture Dam", breed: "thoroughbred" }, person: null, relatives: 2, next: start({ horse: { id: "h2", name: "Beta Fixture" } }), last: null },
            { id: "f3", kind: "person", since: "2099-01-01", horse: null, person: { id: TRAINER, name: "Tess Trainer", kind: "trainer" }, relatives: null, next: null, last: null },
          ],
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  return { posts };
}

test("Virtual Stayblz is the one hub for horses, families, and people", async ({ page }) => {
  const { posts } = await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/my-racing?tab=following");
  await expect(page).toHaveURL(/tab=virtual/);
  await expect(page.getByRole("button", { name: "Following", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Virtual Stayblz/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "My notes" })).toBeVisible();

  const all = page.getByRole("button", { name: "All 5" });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Horses 3" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Families 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "People 1" })).toBeVisible();

  const sharedCards = page.locator(".vs-hub-card").filter({ hasText: "Shared Star" });
  await expect(sharedCards).toHaveCount(2);
  const horse = page.locator(".vs-cards > li").filter({ hasText: "Shared Star" });
  await expect(horse).toHaveCount(1);
  await expect(horse.getByRole("link", { name: "Shared Star" })).toHaveAttribute("href", `/racing/horses/${HORSE}`);
  await expect(horse).toContainText("By Fixture Sire out of Fixture Dam");
  await expect(horse.getByRole("link", { name: /Race 3 · FX/ })).toHaveAttribute("href", `/racing/races/${RACE}`);

  const link = horse.getByRole("link", { name: "Shared Star" });
  const deco = await link.evaluate((el) => getComputedStyle(el).textDecorationLine);
  expect(deco).not.toContain("underline");
  const ink = await link.evaluate((el) => getComputedStyle(el).color);
  expect(ink).toBe("rgb(18, 24, 26)"); // --gx-text, second edition (2026-12-22)
  const border = await page.getByRole("button", { name: "Horses 3" }).evaluate((el) => getComputedStyle(el).borderTopColor);
  expect(border).not.toBe("rgb(13, 159, 116)");
  const taps = await page.locator(".vs-kind, .vs-hub-card .vs-hub-btn, .vs-hub-name, .vs-hub-pill").evaluateAll((els) =>
    els.map((el) => {
      const box = el.getBoundingClientRect();
      return Math.min(box.width, box.height);
    }),
  );
  expect(taps.length).toBeGreaterThan(0);
  for (const size of taps) expect(size).toBeGreaterThanOrEqual(44);

  await horse.getByRole("button", { name: "Note" }).click();
  await expect(page.getByRole("dialog", { name: "Note on Shared Star" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  await horse.getByRole("button", { name: "Share Shared Star" }).click();
  const sheet = page.getByRole("dialog", { name: "Share Shared Star" });
  await expect(sheet.getByText("Share horse", { exact: true })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Copy link" })).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();

  const family = page.locator(".vs-hub-card").filter({ hasText: "Family · 2 relatives on Stayblz" });
  await expect(family.getByRole("link", { name: "Shared Star" })).toHaveAttribute("href", `/racing/horses/${HORSE}`);
  await expect(family).toContainText("Beta Fixture");
  const person = page.locator(".vs-hub-card").filter({ hasText: "Tess Trainer" });
  await expect(person.getByRole("link", { name: "Tess Trainer" })).toHaveAttribute("href", `/racing/people/${TRAINER}`);
  await expect(person).toContainText("No published starts yet.");

  await page.getByRole("button", { name: "People 1" }).click();
  await expect(page.locator(".vs-hub-card")).toHaveCount(1);
  await person.getByRole("button", { name: "Unfollow" }).click();
  await expect(page.getByText("Stopped following Tess Trainer.")).toBeVisible();
  expect(posts.at(-1)).toEqual({ kind: "person", id: TRAINER, on: false });
  await expect(page.getByText(/No people followed yet/)).toBeVisible();
});

for (const width of [390, 768, 1280, 1440]) {
  test(`unified hub fits ${width}px`, async ({ page }) => {
    await mock(page);
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.goto("/my-racing");
    await expect(page.getByRole("button", { name: "All 5" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Only Followed" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `no sideways scroll at ${width}`).toBeLessThanOrEqual(1);
    await page.addStyleTag({ content: ".gx-tabbar{display:none !important}" });
    await page.locator(".mrg").screenshot({ path: `test-results/virtual-hub-${width}.png` });
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    const dark = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(dark, `no sideways scroll in dark at ${width}`).toBeLessThanOrEqual(1);
  });
}

test("a /following bookmark opens Virtual Stayblz", async ({ page }) => {
  await mock(page);
  await page.goto("/following");
  await expect(page).toHaveURL(/\/my-racing\?tab=virtual$/);
  await expect(page.getByRole("button", { name: "All 5" })).toBeVisible();
});
