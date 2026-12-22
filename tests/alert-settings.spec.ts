import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

async function mock(page: Page) {
  const opened: unknown[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { alertSettings: true } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [
            { key: "racing", label: "Racing", description: "", level: "all", default: "all", min: "off", ownSwitches: false },
            { key: "community", label: "Community", description: "", level: "all", default: "all", min: "off", ownSwitches: false },
          ],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/alerts/prefs") {
      return route.fulfill({ json: { prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } } });
    }
    if (path === "/api/my-racing/preferences") return route.fulfill({ json: { preferences: { email_enabled: false } } });
    if (path === "/api/alerts/events") {
      opened.push(req.postDataJSON());
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/api/my-racing/follows/state") return route.fulfill({ json: { state: { horse: false, family: false, person: false, relatives: 0, total: 0 } } });
    if (path === "/api/my-racing/follows" && req.method() === "POST") {
      return route.fulfill({ json: { state: { horse: true, family: false, person: false, relatives: 0, total: 1 } } });
    }
    if (path.startsWith("/api/public/racing/horses/")) {
      return route.fulfill({
        json: {
          horse: { id: "horse-1", name: "Daybreak", country: "USA", breed: "thoroughbred", sex: "mare", color: "Bay", foaled: 2021, breeder: "" },
          stats: {},
          starts: [],
          workouts: [],
        },
      });
    }
    if (path === "/api/tv/status" || path.startsWith("/api/tv/")) return route.fulfill({ json: { state: "offline", live: [], latest: null } });
    return route.fulfill({ json: {} });
  });
  return opened;
}

test("alert settings shows category toggles, quiet hours, and a coming-soon phone field", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings/notifications");
  await expect(page.getByRole("heading", { name: "Alert settings" })).toBeVisible();
  await expect(page.getByText("Live racing")).toBeVisible();
  await expect(page.getByText("Your week on Stayblz")).toBeVisible();
  await expect(page.getByLabel("Mobile number")).toBeDisabled();
  await expect(page.getByText("Phone verification is coming soon.")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("following a horse offers an alert prompt, and a declined push offers email", async ({ page }) => {
  await mock(page);
  await page.goto("/racing/horses/horse-1");
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Want an alert when Daybreak runs?" })).toBeVisible();
  await page.getByRole("button", { name: "Turn on push" }).click();
  await expect(page.getByRole("button", { name: "Use email instead" })).toBeVisible();
});

test("a live TV deep link opens Stayblz TV and records the alert open", async ({ page }) => {
  const opened = await mock(page);
  await page.goto("/stayblz-tv/live/dQw4w9wgGcQ?ref=alert:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  await expect(page).toHaveURL(/\/tv\?/);
  await expect(page).toHaveURL(/watch=dQw4w9wgGcQ/);
  await expect.poll(() => opened.length).toBe(1);
  expect(opened[0]).toMatchObject({ event: "alert_opened", props: { deliveryId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });
});
