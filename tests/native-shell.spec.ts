import { test, expect } from "@playwright/test";
import { appPathFromLink } from "../src/native/links";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan" },
};

test("notification links stay on Stayblz paths", () => {
  expect(appPathFromLink("/horses/1")).toBe("/horses/1");
  expect(appPathFromLink("https://stayblz-app.com/tv?tab=live")).toBe("/tv?tab=live");
  expect(appPathFromLink("https://www.stayblz-app.com/messages")).toBe("/messages");
  expect(appPathFromLink("stayblz://horses/1")).toBe("/horses/1");
  expect(appPathFromLink("stayblz://app/account/notifications")).toBe("/account/notifications");
  expect(appPathFromLink("https://evil.example/horses")).toBeNull();
  expect(appPathFromLink("//evil.example")).toBeNull();
});

test("the website does not register a native push token", async ({ page }) => {
  const asked: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    asked.push(path);
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/features") return route.fulfill({ json: { FEATURE_NATIVE_PUSH: true } });
    if (path.startsWith("/api/notifications")) return route.fulfill({ json: { settings: { enabled: true, categories: [] } } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.goto("/account/notifications");
  await expect(page.getByRole("heading", { name: "Notifications", level: 1 })).toBeVisible();
  await page.waitForTimeout(400);
  expect(asked).not.toContain("/api/push/native-token");
  const native = await page.evaluate(() => {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return cap?.isNativePlatform?.() === true;
  });
  expect(native).toBe(false);
});
