import { expect, test, type Page } from "@playwright/test";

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

async function mock(page: Page, polish: boolean) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { uxPolish1222: polish, alertSettings: true, auctionCatalogReadable: true } });
    if (path === "/api/my-racing/race-watch") {
      return route.fulfill({
        json: {
          building: false,
          updatedAt: null,
          horses: [{
            key: "race:gallops|xs",
            name: "Xs Nme",
            linked: true,
            raceData: { name: "Daybreak", code: "gallops" },
            coverImageId: null,
            lists: [{ kind: "owned", id: "owned-1", role: "lead" }],
            race: { starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, recent: [], nextEntry: { date: "2026-12-22", track: "Keeneland", slug: "keeneland", country: "us", code: "gallops", timezone: "America/New_York", raceNumber: 4, startTime: null } },
          }],
        },
      });
    }
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/overview") return route.fulfill({ json: { enabled: true, building: false, updatedAt: null, tracks: [], upcoming: [], results: [], leaders: { horses: [], jockeys: [], trainers: [] }, stakes: [] } });
    if (path === "/api/notifications/settings") return route.fulfill({ json: { settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: false, subscribed: false } });
    if (path === "/api/alerts/prefs") return route.fulfill({ json: { prefs: { timezone: "America/Denver", quietStart: null, quietEnd: null, dailyCap: 8, emailEnabled: true, categories: {} } } });
    return route.fulfill({ json: {} });
  });
}

test("polish shows the stored entry name and keeps the AI pill off the last rows", async ({ page }) => {
  await mock(page, true);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/dashboard");
    const entries = page.locator(".gd-spot-card").filter({ hasText: "Your entries" });
    await expect(entries.getByText("Xs Nme", { exact: true })).toBeVisible();
    await expect(entries.getByText("Daybreak")).toHaveCount(0);
    await expect(page.locator(".gd-stage .gd-kicker").filter({ hasText: "Horse owner" })).toHaveText("Horse owner");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const clear = await page.evaluate(() => {
      const pill = document.querySelector(".ai-ask")?.getBoundingClientRect();
      const card = [...document.querySelectorAll(".gd-spot-card")].find((node) => node.textContent?.includes("Your entries"));
      const box = card?.getBoundingClientRect();
      if (!pill || !box) return true;
      return box.bottom <= pill.top + 1 || box.top >= pill.bottom - 1;
    });
    expect(clear, `Your entries clears Ask Stayblz AI at ${width}px`).toBeTruthy();
  }
});

test("polish adds a direct Notifications link and a bell gear", async ({ page }) => {
  await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Notifications" })).toHaveAttribute("href", "/account/notifications");
  await page.getByRole("button", { name: "Close menu" }).click();
  await page.getByRole("button", { name: /Notifications/ }).click();
  await page.getByRole("dialog", { name: "Notifications" }).getByRole("link", { name: "Notifications" }).click();
  await expect(page).toHaveURL(/\/account\/notifications/);
  await expect(page.locator("h1")).toHaveText("Notifications");
});

test("an empty entry name is hidden when polish is on", async ({ page }) => {
  await mock(page, true);
  await page.route("**/api/my-racing/race-watch", (route) =>
    route.fulfill({
      json: {
        building: false,
        updatedAt: null,
        horses: [{
          key: "race:gallops|blank",
          name: "",
          linked: true,
          raceData: { name: "Daybreak", code: "gallops" },
          coverImageId: null,
          lists: [{ kind: "owned", id: "owned-1", role: "lead" }],
          race: { starts: 1, wins: 0, places: 0, trainer: null, jockey: null, lastStart: null, recent: [], nextEntry: { date: "2026-12-22", track: "Keeneland", slug: "keeneland", country: "us", code: "gallops", timezone: "America/New_York", raceNumber: 4, startTime: null } },
        }],
      },
    }),
  );
  await page.goto("/dashboard");
  const entries = page.locator(".gd-spot-card").filter({ hasText: "Your entries" });
  await expect(entries.getByText("No horses are entered yet.")).toBeVisible();
  await expect(entries.getByText("Daybreak")).toHaveCount(0);
});
