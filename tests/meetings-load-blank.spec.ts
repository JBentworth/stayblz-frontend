import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

async function mock(page: Page, options: { statusDelayMs?: number; meetingsFailUntilRetry?: boolean }) {
  let meetingsCalls = 0;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/stayblz-data/formfav/status") {
      if (options.statusDelayMs) await new Promise((resolve) => setTimeout(resolve, options.statusDelayMs));
      return json({ enabled: true });
    }
    if (path === "/api/stayblz-data/formfav/meetings") {
      meetingsCalls += 1;
      // The API retries one 503. Keep failing until the page's Try again starts a new load.
      if (options.meetingsFailUntilRetry && meetingsCalls <= 2) return route.fulfill({ status: 500, json: { error: "busy" } });
      const date = today();
      return json({
        from: date,
        to: date,
        partial: false,
        meetings: [
          {
            date,
            raceCode: "gallops",
            timezone: "America/New_York",
            track: "Parx Racing",
            slug: "parx-racing",
            country: "us",
            abandoned: false,
            races: [{ number: 1, name: "Claiming", distance: "6f", raceClass: "CLM", abandoned: false, startTime: `${date}T18:00:00Z`, timezone: "America/New_York", runners: 8 }],
          },
        ],
      });
    }
    return json({});
  });
}

test("meetings appear while the racing status check is still open", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page, { statusDelayMs: 4000 });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await expect(page.getByText("Parx Racing").first()).toBeVisible({ timeout: 3000 });
  await page.screenshot({ path: `${SHOTS}/meetings-load-parallel-1280.png`, fullPage: true, animations: "disabled" });
});

test("a failed meetings load shows Try again instead of a blank page", async ({ page }) => {
  await mock(page, { meetingsFailUntilRetry: true });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Parx Racing")).toHaveCount(0);
  await page.unroute("**/api/**");
  await mock(page, {});
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Parx Racing").first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Parx Racing").first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/meetings-load-reload-1280.png`, fullPage: true, animations: "disabled" });
});
