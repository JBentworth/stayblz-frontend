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

async function mock(page: Page, options: { pushFirst?: boolean; horseName?: string; permissionAnswer?: NotificationPermission } = {}) {
  const opened: unknown[] = [];
  const horseName = options.horseName ?? "Daybreak";
  const permissionAnswer = options.permissionAnswer ?? "denied";
  await page.addInitScript((answer: NotificationPermission) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
    let permission: NotificationPermission = "default";
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => permission });
    Notification.requestPermission = async () => {
      permission = answer;
      return permission;
    };
  }, permissionAnswer);
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { alertSettings: true, alertPromptPushFirst1223: !!options.pushFirst } });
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
      if (req.method() === "POST") return route.fulfill({ json: { prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } } });
      return route.fulfill({ json: { prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: false } } });
    }
    if (path === "/api/my-racing/preferences") return route.fulfill({ json: { preferences: { email_enabled: false } } });
    if (path === "/api/my-racing/race-watch") return route.fulfill({ json: { horses: [], building: false, updatedAt: null } });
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
          horse: { id: "horse-1", name: horseName, country: "USA", breed: "thoroughbred", sex: "mare", color: "Bay", foaled: 2021, breeder: "" },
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

test("alert settings shows category toggles, quiet hours, and the SMS opt-in", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings/notifications");
  await expect(page.getByRole("heading", { name: "Alert settings" })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("Live racing")).toBeVisible();
  await expect(page.getByText("Your week on Stayblz")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Text message" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Mobile number" })).toBeEnabled();
  await expect(page.getByRole("checkbox", { name: /I agree to receive Stayblz alert texts/ })).not.toBeChecked();
  await expect(page.getByText(/HELP for help/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Privacy Policy" }).first()).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("link", { name: "Terms of Service" }).first()).toHaveAttribute("href", "/terms");
  await expect(page.getByRole("switch", { name: "Live racing" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("switch", { name: "Email" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Turn on alerts" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("following a horse offers an alert prompt, and one tap asks the browser", async ({ page }) => {
  await mock(page);
  await page.goto("/racing/horses/horse-1");
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Want an alert when Daybreak runs?" })).toBeVisible();
  await expect(page.getByText("Know the second your horse is entered, scratched or wins.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Maybe later" })).toBeVisible();
  await page.getByRole("button", { name: "Turn on alerts" }).click();
  await expect(page.getByRole("dialog", { name: "Want an alert when Daybreak runs?" })).toHaveCount(0);
});

test("Maybe later closes the prompt, and a denied permission does not ask again", async ({ page }) => {
  await mock(page);
  await page.goto("/racing/horses/horse-1");
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Want an alert when Daybreak runs?" })).toBeVisible();
  await page.getByRole("button", { name: "Maybe later" }).click();
  await expect(page.getByRole("dialog", { name: "Want an alert when Daybreak runs?" })).toHaveCount(0);
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => "denied" });
  });
  await page.goto("/racing/horses/horse-1");
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Want an alert when Daybreak runs?" })).toHaveCount(0);
  await page.goto("/settings/notifications");
  await expect(page.getByText("How to turn on alerts")).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn on alerts" })).toHaveCount(0);
});

test("push-first sheet keeps push primary and the registered horse name", async ({ page }) => {
  await mock(page, { pushFirst: true, horseName: "Xs NME", permissionAnswer: "default" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/racing/horses/horse-1");
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Want an alert when Xs NME runs?" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Turn on push alerts" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Also email me" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Maybe later" })).toBeVisible();
  await expect(sheet.getByText("Use email instead")).toHaveCount(0);
  await expect(sheet.getByText("Xs Nme", { exact: true })).toHaveCount(0);
  await expect(sheet.getByRole("heading", { name: "Want an alert when Xs NME runs?" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("when push stays off, Allow notifications stays primary and email stays secondary", async ({ page }) => {
  await mock(page, { pushFirst: true, horseName: "Xs NME", permissionAnswer: "default" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/racing/horses/horse-1");
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Want an alert when Xs NME runs?" });
  await sheet.getByRole("button", { name: "Turn on push alerts" }).click();
  await expect(sheet.getByRole("button", { name: "Allow notifications" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Also email me" })).toBeVisible();
  await expect(sheet.getByText("Push is still off. Tap Allow notifications to try again.")).toBeVisible();
  await expect(sheet.getByText("Use email instead")).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: "Maybe later" })).toBeVisible();
});

test("push-first sheet stays usable at 768 and 1440", async ({ page }) => {
  await mock(page, { pushFirst: true, horseName: "Xs NME" });
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/racing/horses/horse-1");
    await page.evaluate(() => localStorage.removeItem("stayblz.alerts.promptDismissedAt"));
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Want an alert when Xs NME runs?" });
    await expect(sheet.getByRole("button", { name: "Turn on push alerts" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Also email me" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await sheet.getByRole("button", { name: "Maybe later" }).click();
  }
});

test("a live TV deep link opens Stayblz TV and records the alert open", async ({ page }) => {
  const opened = await mock(page);
  await page.goto("/stayblz-tv/live/dQw4w9wgGcQ?ref=alert:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  await expect(page).toHaveURL(/\/tv\?/);
  await expect(page).toHaveURL(/watch=dQw4w9wgGcQ/);
  await expect.poll(() => opened.length).toBe(1);
  expect(opened[0]).toMatchObject({ event: "alert_opened", props: { deliveryId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } });
});
