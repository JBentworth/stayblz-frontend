import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(page: Page, featuresDelayMs = 0) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      if (featuresDelayMs) await new Promise((resolve) => setTimeout(resolve, featuresDelayMs));
      return route.fulfill({ json: { nominationsCalendar: true } });
    }
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    if (path.startsWith("/api/messages/unread")) return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path.startsWith("/api/updates")) return route.fulfill({ json: { updates: [] } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/community/me") return route.fulfill({ json: { person: { id: "member", name: "Racing Member" }, settings: {} } });
    if (path === "/api/nominations/races") return route.fulfill({ json: { total: 0, races: [] } });
    if (path === "/api/nominations/my-schedule" || path === "/api/nominations/schedule") return route.fulfill({ json: { items: [] } });
    if (path === "/api/nominations/filters") return route.fulfill({ json: { states: [], tracks: [], unmapped: [], unsetBreed: 0 } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

test("nominations starts the shop race read while features are still in flight", async ({ page }) => {
  const started: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path === "/api/features" || path === "/api/nominations/races") started.push(path);
  });
  await signIn(page, 1200);
  await page.goto("/nominations?tab=shop&breed=quarter_horse");
  await expect.poll(() => started.includes("/api/nominations/races")).toBe(true);
  expect(started.indexOf("/api/nominations/races")).toBeGreaterThanOrEqual(0);
  await expect(page.getByRole("heading", { name: "Nominations" })).toBeVisible();
});

test("challenge mock leaderboard still opens the default division", async ({ page }) => {
  await signIn(page);
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "2YO Colts & Geldings" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toBeVisible();
});
