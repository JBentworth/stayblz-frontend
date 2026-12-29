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

const CONSENT =
  "I agree to receive Stayblz alert texts at this mobile number, including racing alerts. Message frequency varies. Message and data rates may apply. Reply STOP to opt out. Reply HELP for help. Reply START to opt back in. We will not share mobile information with third parties for promotional or marketing purposes.";

type SmsState = {
  sms: true;
  phone: string | null;
  alertsOptedIn: boolean;
  carrierOptedOut: boolean;
  consentText: string;
  consentAcceptedAt: string | null;
  sendingReady: boolean;
};

function emptySms(sendingReady = true): SmsState {
  return {
    sms: true,
    phone: null,
    alertsOptedIn: false,
    carrierOptedOut: false,
    consentText: CONSENT,
    consentAcceptedAt: null,
    sendingReady,
  };
}

async function mock(page: Page, { sms = true, route = true, sendingReady = true, initial }: { sms?: boolean; route?: boolean; sendingReady?: boolean; initial?: Partial<SmsState> } = {}) {
  const saved: unknown[] = [];
  const sends: string[] = [];
  let state: SmsState = { ...emptySms(sendingReady), ...initial };
  await page.route("**/api/**", async (reqRoute) => {
    const req = reqRoute.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (path.includes("/sms") && req.method() !== "GET" && path !== "/api/sms/alerts" && path !== "/api/sms/alerts/opt-out") {
      sends.push(`${req.method()} ${path}`);
    }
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
    if (path === "/api/sms/alerts" || path === "/api/sms/alerts/opt-out") {
      if (!sms || !route) return reqRoute.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      if (path === "/api/sms/alerts/opt-out" && req.method() === "POST") {
        state = { ...state, alertsOptedIn: false };
        return reqRoute.fulfill({ json: state });
      }
      if (req.method() === "PUT") {
        const body = req.postDataJSON() as { phone?: string; alertsOptedIn?: boolean; consentAccepted?: boolean };
        saved.push(body);
        const digits = String(body.phone ?? "").replace(/\D/g, "");
        const phone = digits.length === 10 ? `+1${digits}` : digits.length === 11 && digits.startsWith("1") ? `+${digits}` : body.phone || state.phone;
        state = {
          ...state,
          phone: phone || null,
          alertsOptedIn: body.alertsOptedIn === true && body.consentAccepted === true && !!phone,
          consentAcceptedAt: body.consentAccepted ? "2026-12-21T02:00:00.000Z" : state.consentAcceptedAt,
        };
      }
      return reqRoute.fulfill({ json: state });
    }
    return reqRoute.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
  return { saved, sends, state: () => state };
}

async function saveClearsTabBar(page: Page) {
  const save = page.getByRole("button", { name: "Save text alerts" });
  await save.scrollIntoViewIfNeeded();
  const overlap = await page.evaluate(() => {
    const button = document.querySelector(".nt-sms-save .btn-primary");
    const bar = document.querySelector(".gx-tabbar");
    if (!button) return 999;
    const buttonBox = button.getBoundingClientRect();
    if (!bar) return 0;
    const barBox = bar.getBoundingClientRect();
    return buttonBox.bottom - barBox.top;
  });
  expect(overlap, "Save text alerts sits above the bottom bar").toBeLessThanOrEqual(0);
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

test("signed-in alert settings show the 10DLC SMS opt-in", async ({ page }) => {
  await mock(page, { sms: true });
  await page.route("**/api/features", (route) => route.fulfill({ json: { sms: true, alertSettings: true } }));
  await page.route("**/api/alerts/prefs", (route) =>
    route.fulfill({ json: { prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } } }),
  );
  await page.goto("/settings/notifications");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Text message" }) });
  await expect(section.getByRole("textbox", { name: "Mobile number" })).toBeVisible();
  const consent = section.getByRole("checkbox", { name: /I agree to receive Stayblz alert texts/ });
  await expect(consent).toBeVisible();
  await expect(consent).not.toBeChecked();
  await expect(section.getByText(/Message frequency varies/)).toBeVisible();
  await expect(section.getByText(/Message and data rates may apply/)).toBeVisible();
  await expect(section.getByText(/Reply STOP to opt out/)).toBeVisible();
  await expect(section.getByText(/HELP for help/)).toBeVisible();
  await expect(section.getByRole("link", { name: "Privacy Policy" }).first()).toHaveAttribute("href", "/privacy");
  await expect(section.getByRole("link", { name: "Terms of Service" }).first()).toHaveAttribute("href", "/terms");
  await section.getByRole("link", { name: "Terms of Service" }).first().click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
});

test("a member can save a mobile number, agree to texts, and turn alerts on", async ({ page }) => {
  const { saved, sends } = await mock(page, { sms: true });
  await page.goto("/account/notifications");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Text message" }) });
  await expect(section).toBeVisible();
  await expect(section.getByRole("checkbox", { name: /^Text alerts/ })).toBeDisabled();
  await section.getByRole("textbox", { name: "Mobile number" }).fill("8595550199");
  await section.getByRole("checkbox", { name: /I agree to receive Stayblz alert texts/ }).check();
  await section.getByRole("checkbox", { name: /^Text alerts/ }).check();
  await section.getByRole("button", { name: "Save text alerts" }).click();
  await expect(section.getByText("Saved. Text alerts are on.")).toBeVisible();
  await expect(section.getByText("Saved as (859) 555-0199.")).toBeVisible();
  expect(saved).toContainEqual({
    phone: "+18595550199",
    alertsOptedIn: true,
    consentAccepted: true,
  });
  expect(sends).toEqual([]);
});

test("opt out keeps the number and sending not ready stays in plain words", async ({ page }) => {
  await mock(page, {
    sms: true,
    sendingReady: false,
    initial: { phone: "+18595550199", alertsOptedIn: true, consentAcceptedAt: "2026-12-21T02:00:00.000Z" },
  });
  await page.goto("/account/notifications");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Text message" }) });
  await expect(section.getByText("Stayblz isn't sending text alerts yet. You can still save your number and choice.")).toBeVisible();
  await expect(section.getByText("sendingReady")).toHaveCount(0);
  await section.getByRole("button", { name: "Turn off text alerts" }).click();
  await expect(section.getByText("Text alerts are off. Your mobile number is still saved.")).toBeVisible();
  await expect(section.getByText("Saved as (859) 555-0199.")).toBeVisible();
});

test("racing alerts say they can also arrive by text", async ({ page }) => {
  await mock(page, { sms: true });
  await page.goto("/my-racing?tab=alerts");
  await expect(page.getByText("HOW ALERTS ARRIVE", { exact: true })).toBeVisible();
  await expect(page.getByText(/Racing and tune-in alerts can also arrive by text/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toHaveAttribute("href", "/account/notifications");
});

test("text settings fit phone and desktop, and Save clears the bottom bar", async ({ page }) => {
  test.setTimeout(120000);
  await mock(page, {
    sms: true,
    initial: { phone: "+18595550199", alertsOptedIn: true, consentAcceptedAt: "2026-12-21T02:00:00.000Z" },
  });
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width <= 768 ? 844 : 900 });
      await page.goto("/account/notifications");
      await expect(page.getByRole("heading", { name: "Text message" })).toBeVisible({ timeout: 15000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${width} ${theme}`).toBeLessThanOrEqual(1);
      if (width <= 768) await saveClearsTabBar(page);
    }
  }
});
