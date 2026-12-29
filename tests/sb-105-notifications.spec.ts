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

async function mock(page: Page, { sms = false, smsRoute = false, devices = 3 }: { sms?: boolean; smsRoute?: boolean; devices?: number } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { alertSettings: true, sms, uxPolish1222: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices },
          categories: [
            { key: "racing", label: "Racing", description: "", level: "all", default: "all", min: "off", ownSwitches: false },
            { key: "pre_race_followed", label: "Followed horse pre-race", description: "", level: "all", default: "all", min: "off", ownSwitches: false },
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
    if (path === "/api/my-racing/preferences") {
      return route.fulfill({ json: { preferences: { entry_alerts: true, workout_alerts: true, result_alerts: true, email_enabled: true } } });
    }
    if (path === "/api/sms/alerts") {
      if (!sms || !smsRoute) return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      return route.fulfill({
        json: { sms: true, phone: null, alertsOptedIn: false, carrierOptedOut: false, consentText: "", consentAcceptedAt: null, sendingReady: true },
      });
    }
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    return route.fulfill({ json: {} });
  });
}

test("old notification URLs land on the one Notifications page", async ({ page }) => {
  await mock(page);
  await page.goto("/settings/notifications?enable=push");
  await expect(page).toHaveURL(/\/account\/notifications\?enable=push/);
  await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What to send" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Quiet hours and cap" })).toBeVisible();
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/account\/notifications$/);
  await page.goto("/my-racing?tab=alerts");
  await expect(page).toHaveURL(/\/account\/notifications$/);
});

test("push status uses this device, and the turn-on banner stays off the settings page", async ({ page }) => {
  await mock(page, { devices: 3 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/notifications");
  await expect(page.getByRole("heading", { name: "This device" })).toBeVisible();
  await expect(page.getByText(/This device is off/).first()).toBeVisible();
  await expect(page.getByRole("note", { name: "Turn on notifications" })).toHaveCount(0);
  await page.waitForTimeout(4000);
  await expect(page.getByRole("note", { name: "Turn on notifications" })).toHaveCount(0);
});

test("the SMS form stays hidden until text alerts are connected", async ({ page }) => {
  await mock(page, { sms: true, smsRoute: false });
  await page.goto("/account/notifications");
  await expect(page.getByRole("heading", { name: "This device" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Text message" })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Mobile number" })).toHaveCount(0);
});

test("connected SMS still shows the consent form on Notifications", async ({ page }) => {
  await mock(page, { sms: true, smsRoute: true });
  await page.goto("/settings/notifications");
  await expect(page.getByRole("heading", { name: "Text message" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /I agree to receive Stayblz alert texts/ })).not.toBeChecked();
});
