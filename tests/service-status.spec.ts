import { test, expect, type Page } from "@playwright/test";
import { verdictFor, type Measured, type ServerSide } from "../src/components/status/speedRules";

// Error handling (2026-11-25): the /status page (live check + what each message means), the connection notice
// re-checking by itself and saying "Back online", and plain words for "too many requests".

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "PH", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: true },
};

/** `server.up` decides what /api/status, /api/health and everything else answer. */
interface Server {
  up: boolean;
  notice?: string | null;
  database?: string;
  databaseMs?: number;
  typicalMs?: number | null;
  callRelay?: string;
}
async function api(page: Page, me: Record<string, unknown> | null, server: Server) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh")
      return me ? route.fulfill({ json: { user: me } }) : route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    if (path === "/api/status")
      return server.up
        ? route.fulfill({
            json: {
              ok: true,
              server: "up",
              database: server.database ?? "ok",
              databaseMs: server.databaseMs ?? 40,
              uptimeSeconds: 3600,
              notice: server.notice ?? null,
              pushAlerts: "on",
              callRelay: server.callRelay ?? "on",
              speed: { typicalMs: server.typicalMs === undefined ? 120 : server.typicalMs, slowMs: 400, requests: 90, errorPercent: 0, busyMs: 1, windowMinutes: 5 },
              time: new Date().toISOString(),
            },
          })
        : route.fulfill({ status: 503, contentType: "text/html", body: "<html>Service Suspended</html>" });
    if (path === "/api/health")
      return server.up ? route.fulfill({ json: { ok: true } }) : route.fulfill({ status: 502, contentType: "text/plain", body: "Bad gateway" });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: !!me } });
    // Everything else behaves like the real server: answers when up, 503 when down.
    return server.up ? route.fulfill({ json: {} }) : route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
}

test("the status page checks Stayblz live and explains every message", async ({ page }) => {
  await api(page, null, { up: true, notice: "Stayblz moves to its new server on 1 December." });
  await page.goto("/status");
  await expect(page.getByRole("heading", { name: "Is Stayblz working?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Everything's working" })).toBeVisible();
  await expect(page.getByText("From the Stayblz team:")).toBeVisible();
  await expect(page.getByText("Stayblz moves to its new server on 1 December.")).toBeVisible();
  await expect(page.locator(".svc-rows")).toContainText("Online");
  await expect(page.locator(".svc-rows")).toContainText(/Answering · \d+/);
  await expect(page.locator(".svc-rows")).toContainText("Working");
  for (const words of ["“Can't reach Stayblz”", "“Too many requests in a short time”", "“A newer version of Stayblz is ready”"])
    await expect(page.getByText(words)).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh the app" })).toBeVisible();
});

test("when the server is down the page says so, and says when it's back", async ({ page }) => {
  const server = { up: false };
  await api(page, null, server);
  await page.goto("/status");
  await expect(page.getByRole("heading", { name: "Stayblz isn't answering" })).toBeVisible();
  await expect(page.locator(".svc-rows")).toContainText("Not answering");
  await expect(page.locator(".svc-rows")).toContainText("Unknown until the server answers");
  server.up = true;
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("heading", { name: "Everything's working" })).toBeVisible();
});

test("the connection notice links to the status page and says Back online by itself", async ({ page }) => {
  const server = { up: false };
  await api(page, member, server);
  await page.goto("/account/preferences");
  await page.route("**/api/auth/preferences", (route) => route.fulfill({ status: 502, contentType: "text/plain", body: "Bad gateway" }));
  // click, not check(): the box rightly snaps back when the save fails.
  await page.getByRole("checkbox", { name: /Email me Stayblz news/ }).click();
  const notice = page.getByRole("status", { name: "Connection status" });
  await expect(notice).toContainText("Can't reach Stayblz");
  await expect(page.getByRole("alert")).toContainText("isn't answering right now");
  await expect(notice.getByRole("link", { name: "Details" })).toHaveAttribute("href", "/status");
  await notice.getByRole("button", { name: "Try now" }).click();
  await expect(notice).toContainText("Can't reach Stayblz");
  // "Back online" is only for outages people could notice (4 s or more), not one-request blips.
  await page.waitForTimeout(4200);
  server.up = true;
  await notice.getByRole("button", { name: "Try now" }).click();
  await expect(notice).toContainText("Back online");
  await expect(notice).toHaveCount(0, { timeout: 8000 });
});

test("too many requests says how long to wait instead of 'try again later'", async ({ page }) => {
  await api(page, member, { up: true });
  await page.goto("/account/preferences");
  await page.route("**/api/auth/preferences", (route) =>
    route.fulfill({ status: 429, headers: { "Retry-After": "30" }, json: { error: "Too many attempts. Please try again later.", retryAfterSeconds: 30 } }),
  );
  // click, not check(): the box rightly snaps back when the save fails.
  await page.getByRole("checkbox", { name: /Email me Stayblz news/ }).click();
  await expect(page.getByRole("alert")).toContainText("Please wait 30 seconds and try again.");
});

// Speed check (2026-12-08): "is it my internet or Stayblz?" The page times this device's connection and download,
// the Stayblz server, and shows the server's own numbers beside them.
test.describe("speed check", () => {
  const speed = (page: Page) => page.getByRole("region", { name: "Speed check: is it my internet or Stayblz?" });

  test("fast on both sides: says so and shows each measurement", async ({ page }) => {
    await api(page, null, { up: true });
    await page.goto("/status");
    await speed(page).getByRole("button", { name: "Check speed" }).click();
    await expect(speed(page).getByRole("heading", { name: "Your internet and Stayblz are both fast right now" })).toBeVisible({ timeout: 20_000 });
    await expect(speed(page)).toContainText("Your side");
    await expect(speed(page)).toContainText("Stayblz's side");
    await expect(speed(page)).toContainText(/Your connection[\s\S]*\d+ ms/);
    await expect(speed(page)).toContainText(/Download speed[\s\S]*Mbps/);
    await expect(speed(page)).toContainText(/Database[\s\S]*40 ms/);
    await expect(speed(page)).toContainText(/Recent answers[\s\S]*120 ms/);
    await expect(speed(page).getByRole("button", { name: "Run again" })).toBeEnabled();
    // The measurements only ever go to Stayblz's own addresses.
    await expect(page.getByText(/Couldn't measure|No answer/)).toHaveCount(0);
  });

  test("a slow server is named as Stayblz's side, not the visitor's", async ({ page }) => {
    await api(page, null, { up: true, databaseMs: 2600, typicalMs: 3100 });
    await page.goto("/status");
    await speed(page).getByRole("button", { name: "Check speed" }).click();
    await expect(speed(page).getByRole("heading", { name: "It looks like Stayblz" })).toBeVisible({ timeout: 20_000 });
    await expect(speed(page)).toContainText("it's on us");
    await expect(speed(page)).toContainText(/Database[\s\S]*2\.6 s[\s\S]*Slow/);
  });

  test("a slow connection is named as the visitor's side", async ({ page }) => {
    await api(page, null, { up: true });
    // Everything from this device is slow, the website included; the server's own numbers are fine.
    const slow = async (route: import("@playwright/test").Route) => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      await route.fallback();
    };
    await page.route("**/speed/ping.txt*", slow);
    await page.route("**/api/health", slow);
    await page.goto("/status");
    await speed(page).getByRole("button", { name: "Check speed" }).click();
    await expect(speed(page).getByRole("heading", { name: "It looks like your connection" })).toBeVisible({ timeout: 30_000 });
    await expect(speed(page)).toContainText("switch between Wi-Fi and mobile data");
  });

  test("the rules for whose side is slow", () => {
    const fine: ServerSide = { database: "ok", databaseMs: 200, typicalMs: 300, slowMs: 900, busyMs: 2, errorPercent: 0 };
    const quick: Measured = { siteMs: 60, apiMs: 400, downMbps: 40 };
    expect(verdictFor(true, quick, fine)).toBe("good");
    expect(verdictFor(false, quick, fine)).toBe("offline");
    expect(verdictFor(true, { siteMs: null, apiMs: null, downMbps: null }, fine)).toBe("unreachable");
    // A slow trip to the website, or a slow download, is the visitor's connection. The server's share is what is
    // left after that trip, so a slow connection alone never blames Stayblz.
    expect(verdictFor(true, { siteMs: 1400, apiMs: 1700, downMbps: 30 }, fine)).toBe("you");
    expect(verdictFor(true, { siteMs: 90, apiMs: 420, downMbps: 0.6 }, fine)).toBe("you");
    // The server answering slowly, not at all, or reporting a slow or down database is Stayblz.
    expect(verdictFor(true, { siteMs: 60, apiMs: 2400, downMbps: 40 }, fine)).toBe("us");
    expect(verdictFor(true, { siteMs: 60, apiMs: null, downMbps: 40 }, fine)).toBe("us");
    expect(verdictFor(true, quick, { ...fine, database: "down" })).toBe("us");
    expect(verdictFor(true, quick, { ...fine, databaseMs: 1900 })).toBe("us");
    expect(verdictFor(true, quick, { ...fine, typicalMs: 2200 })).toBe("us");
    expect(verdictFor(true, { siteMs: 1400, apiMs: 4000, downMbps: 30 }, fine)).toBe("both");
    // A quiet server (no recent requests to time) and a failed download are not counted against anyone.
    expect(verdictFor(true, { siteMs: 60, apiMs: 400, downMbps: null }, { ...fine, typicalMs: null })).toBe("good");
  });
});

test("one slow request right after a restart is not called a slow server", async ({ page }) => {
  await page.route("**/api/status", (route) =>
    route.fulfill({
      json: { ok: true, server: "up", database: "ok", databaseMs: 200, uptimeSeconds: 20, notice: null, pushAlerts: "on", callRelay: "on", speed: { typicalMs: 2900, slowMs: 2900, requests: 1, errorPercent: 0, busyMs: 0, windowMinutes: 5 }, time: new Date().toISOString() },
    }),
  );
  await page.route("**/api/health", (route) => route.fulfill({ json: { ok: true } }));
  await page.route("**/api/auth/**", (route) => route.fulfill({ status: 401, json: { error: "Sign in to continue." } }));
  await page.goto("/status");
  const speed = page.getByRole("region", { name: "Speed check: is it my internet or Stayblz?" });
  await speed.getByRole("button", { name: "Check speed" }).click();
  await expect(speed.getByRole("heading", { name: "Your internet and Stayblz are both fast right now" })).toBeVisible({ timeout: 20_000 });
  await expect(speed).toContainText(/Recent answers[\s\S]*Quiet/);
});

test("the status page says when the call relay is failing", async ({ page }) => {
  await api(page, null, { up: true, callRelay: "failing" });
  await page.goto("/status");
  await expect(page.locator(".svc-rows")).toContainText("Limited: calls between some phone or office networks may not connect");
});

test("a page that can't download while offline says so, keeps the menu, and opens by itself when the connection returns", async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await api(page, member, { up: true });
  await page.goto("/account/preferences");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  // Billing is a separate small download that hasn't been fetched yet.
  let blocked = true;
  await page.route(/\/src\/pages\/Billing\.tsx/, (route) => (blocked ? route.abort("internetdisconnected") : route.fallback()));
  await context.setOffline(true);
  await page.evaluate(() => {
    history.pushState({}, "", "/billing");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await expect(page.getByText("Waiting for your connection…")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(page.getByText(/Failed to fetch|TypeError|dynamically imported/)).toHaveCount(0);
  blocked = false;
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "You're offline" })).toHaveCount(0, { timeout: 15_000 });
  await expect(page).toHaveURL(/\/billing/);
  await expect(page.locator(".status-card")).toHaveCount(0);
});
