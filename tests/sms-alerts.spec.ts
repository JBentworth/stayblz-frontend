import { test, expect, type Page } from "@playwright/test";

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
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const categories = [
  { key: "racing", label: "Racing you follow", description: "Entries and results.", level: "all", default: "all", min: "off", ownSwitches: false },
  { key: "tune_in", label: "Tune-in alerts", description: "When a followed horse is about to race.", level: "all", default: "all", min: "off", ownSwitches: false },
  { key: "billing", label: "Billing and payments", description: "Bills and receipts.", level: "all", default: "all", min: "bell", ownSwitches: false },
];

type SmsState = {
  phone: string | null;
  phoneDisplay: string | null;
  optedIn: boolean;
  enabled: boolean;
  types: { key: string; label: string; description: string; enabled: boolean }[];
};

function emptySms(): SmsState {
  return {
    phone: null,
    phoneDisplay: null,
    optedIn: false,
    enabled: false,
    types: [
      { key: "racing", label: "Racing you follow", description: "Entries, scratches, results, and workouts.", enabled: true },
      { key: "tune_in", label: "Tune-in alerts", description: "When a horse you follow is about to race or is live.", enabled: true },
      { key: "billing", label: "Billing and payments", description: "Bills, receipts, and failed charges.", enabled: true },
    ],
  };
}

async function mock(page: Page, { sms = true, route = true }: { sms?: boolean; route?: boolean } = {}) {
  const saved: unknown[] = [];
  const sends: string[] = [];
  let state = emptySms();
  await page.route("**/api/**", async (reqRoute) => {
    const req = reqRoute.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (path.includes("/sms") && req.method() !== "GET" && path !== "/api/notifications/sms") sends.push(`${req.method()} ${path}`);
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return reqRoute.fulfill({ json: { user: member } });
    }
    if (path === "/api/features") return reqRoute.fulfill({ json: { sms } });
    if (path === "/api/workspaces") return reqRoute.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return reqRoute.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/notifications/settings") {
      return reqRoute.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories,
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return reqRoute.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") {
      return reqRoute.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0, now: new Date().toISOString() } });
    }
    if (path === "/api/my-racing/preferences") {
      return reqRoute.fulfill({ json: { preferences: { entry_alerts: true, workout_alerts: true, result_alerts: true, email_enabled: false } } });
    }
    if (path === "/api/notifications/sms") {
      if (!sms || !route) return reqRoute.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      if (req.method() === "PUT" || req.method() === "POST") {
        const body = req.postDataJSON() as { phone?: string; optedIn?: boolean; enabled?: boolean; types?: Record<string, boolean> };
        saved.push(body);
        const digits = String(body.phone ?? "").replace(/\D/g, "");
        const phone = digits.length === 10 ? `+1${digits}` : digits.length === 11 && digits.startsWith("1") ? `+${digits}` : body.phone || null;
        state = {
          phone: phone || null,
          phoneDisplay: phone === "+18595550199" ? "(859) 555-0199" : phone,
          optedIn: body.optedIn === true,
          enabled: body.enabled === true && body.optedIn === true && !!phone,
          types: state.types.map((item) => ({ ...item, enabled: body.types?.[item.key] ?? item.enabled })),
        };
      }
      return reqRoute.fulfill({ json: state });
    }
    return reqRoute.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
  return { saved, sends, state: () => state };
}

test("text message settings stay hidden while sms is off", async ({ page }) => {
  await mock(page, { sms: false });
  await page.goto("/account/notifications");
  await expect(page.getByRole("heading", { name: "This device" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Text message" })).toHaveCount(0);
  await page.goto("/my-racing?tab=alerts");
  await expect(page.getByText("HOW ALERTS ARRIVE", { exact: true })).toBeVisible();
  await expect(page.getByText(/can also arrive by text/)).toHaveCount(0);
});

test("a member can save a mobile number, agree to texts, and choose alert types", async ({ page }) => {
  const { saved, sends } = await mock(page, { sms: true });
  await page.goto("/account/notifications");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Text message" }) });
  await expect(section).toBeVisible();
  await expect(section.getByRole("checkbox", { name: /^Text alerts/ })).toBeDisabled();
  await section.getByRole("textbox", { name: "Mobile number" }).fill("8595550199");
  await section.getByRole("checkbox", { name: /I agree to receive Stayblz text alerts/ }).check();
  await section.getByRole("checkbox", { name: /^Text alerts/ }).check();
  await section.getByRole("checkbox", { name: /Tune-in alerts/ }).uncheck();
  await section.getByRole("button", { name: "Save text alerts" }).click();
  await expect(section.getByText("Text alerts are on. Each text includes a link back to Stayblz.")).toBeVisible();
  await expect(section.getByText("Saved as (859) 555-0199.")).toBeVisible();
  expect(saved).toContainEqual({
    phone: "+18595550199",
    optedIn: true,
    enabled: true,
    types: { racing: true, tune_in: false, billing: true },
  });
  expect(sends).toEqual([]);
});

test("racing alerts say they can also arrive by text", async ({ page }) => {
  await mock(page, { sms: true });
  await page.goto("/my-racing?tab=alerts");
  await expect(page.getByText("HOW ALERTS ARRIVE", { exact: true })).toBeVisible();
  await expect(page.getByText(/Racing and tune-in alerts can also arrive by text/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toHaveAttribute("href", "/account/notifications");
});

test("text settings fit phone and desktop, light and dark", async ({ page }) => {
  await mock(page, { sms: true });
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/account/notifications");
      await expect(page.getByRole("heading", { name: "Text message" })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${width} ${theme}`).toBeLessThanOrEqual(1);
    }
  }
});
