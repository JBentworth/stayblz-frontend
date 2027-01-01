import { expect, test, type Page } from "@playwright/test";
import { todayISO } from "../src/components/racing/format";

const member = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  username: "owner",
  displayName: "Example Owner",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Example", lastName: "Owner", country: "US", racingRole: "owner" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.sessionHint", "in");
    localStorage.setItem("stayblz.alerts.defaultsOn", "1");
  });
}

async function mockCommon(page: Page) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") {
      return json({
        alertSettings: true,
        nominationsCalendar: true,
        stakesUpcomingPast: true,
        barnAssistant: true,
      });
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: "stable-1", name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/community/me") return json({ person: { id: member.id, name: "Example Owner" }, settings: {} });
    if (path === "/api/alerts/prefs") {
      return json({ prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } });
    }
    if (path === "/api/my-racing/preferences") {
      return json({ preferences: { entry_alerts: true, workout_alerts: true, result_alerts: true, email_enabled: true } });
    }
    if (path === "/api/notifications/settings") {
      return json({
        settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
        categories: [],
        push: { available: false, publicKey: null },
      });
    }
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/nominations/races") {
      return json({
        races: [
          {
            id: "wy-derby",
            name: "Wyoming Downs Derby",
            year: 2027,
            breed: url.searchParams.get("breed") || "quarter_horse",
            state: "WY",
            track: { id: "wyd", name: "Wyoming Downs", slug: "wyoming-downs", state: "WY" },
            trialsText: "Friday, September 10, 2027",
            finalsText: "Finals; TBA",
            payable: true,
            statusBucket: "upcoming",
            deadlines: [{ id: "d1", label: "Payment", dueOn: "2027-03-01", amountCents: 25000 }],
          },
        ],
        total: 1,
      });
    }
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/nominations/filters") return json({ states: [{ state: "WY", name: "Wyoming", count: 9 }], tracks: [], unmapped: [], unsetBreed: 0 });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Bishop Racing",
        settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
        merchant: null,
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 960 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 1,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/invoices") return json({ invoices: [{ id: "inv-1", status: "paid", paidAt: "2027-01-01", issuedAt: "2027-01-01", createdAt: "2027-01-01", totalCents: 1000 }] });
    if (path === "/api/workspace/billing/payments") {
      return json({
        payments: [{ id: "pay-1", invoiceId: "inv-1", channel: "card", method: {}, amount: 1030, invoiceAmount: 1000, cardFee: 30, fee: 70, net: 960, refunded: 0, status: "succeeded", createdAt: "2027-01-01T18:00:00Z" }],
      });
    }
    if (path === "/api/workspace/billing/clients") return json({ clients: [{ id: "c1", name: "Pat" }] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      const today = todayISO();
      return json({
        from: today,
        to: today,
        partial: false,
        meetings: [
          {
            date: today,
            raceCode: "gallops",
            timezone: "America/Denver",
            track: "Wyoming Downs",
            slug: "wyoming-downs",
            country: "us",
            abandoned: false,
            races: [{ number: 1, name: "Allowance", distance: "6f", raceClass: "ALW", abandoned: false, startTime: `${today}T18:00:00Z`, timezone: "America/Denver", runners: 6 }],
          },
          {
            date: "2026-12-01",
            raceCode: "gallops",
            timezone: "America/Denver",
            track: "Old Track",
            slug: "old-track",
            country: "us",
            abandoned: false,
            races: [{ number: 1, name: "Old race", distance: "6f", raceClass: "ALW", abandoned: false, startTime: "2026-12-01T18:00:00Z", timezone: "America/Denver", runners: 6 }],
          },
        ],
      });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return json({
        form: {
          date: url.searchParams.get("date"),
          track: "Wyoming Downs",
          raceNumber: 1,
          raceName: "Allowance",
          distance: "6f",
          raceClass: "ALW",
          abandoned: false,
          startTime: `${url.searchParams.get("date")}T18:00:00Z`,
          timezone: "America/Denver",
          prizeMoney: "20000",
          numberOfRunners: 2,
          runners: [],
        },
        predictions: null,
        results: {
          status: "official",
          placings: [
            { position: 1, number: 1, name: "First Horse", jockey: "A Rider", margin: null, startingPrice: null },
            { position: 2, number: 2, name: "Second Horse", jockey: "B Rider", margin: null, startingPrice: null },
          ],
        },
      });
    }
    return json({});
  });
}

for (const width of [390, 1440]) {
  test(`QA frontend batch stays readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await signedIn(page);
    await mockCommon(page);

    await page.goto("/account/notifications");
    await expect(page.getByRole("switch", { name: "Email" })).toBeDisabled();
    await expect(page.getByRole("switch", { name: "Email" })).toHaveAttribute("aria-checked", "false");
    await expect(page.getByText("Email sending isn't configured yet. We'll save your choice for when email alerts start.")).toBeVisible();

    await page.goto("/nominations?tab=shop&breed=quarter_horse");
    await expect(page.getByRole("heading", { name: "Wyoming Downs Derby" })).toBeVisible();
    await expect(page.getByText("Friday, September 10, 2027")).toBeVisible();
    await expect(page.getByText("Friday, Friday, September 10, 2027")).toHaveCount(0);
    await expect(page.getByText("Finals; TBA")).toHaveCount(0);
    await expect(page.getByText("Dates TBA")).toBeVisible();
    await expect(page.getByRole("button", { name: "Wyoming · 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Wyoming · 9" })).toHaveCount(0);

    await page.goto("/workspace");
    await expect(page.getByRole("link", { name: /Net to barn, last 30 days/ })).toContainText("$9.60");

    await page.goto("/workspace/billing");
    await expect(page.getByRole("heading", { name: "Net to barn" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("$9.60").first()).toBeVisible();
    await expect(page.getByText("Collected (incl. $0.30 card fee)")).toBeVisible();

    await page.goto("/stayblz-data");
    await expect(page.getByText("Wyoming Downs")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Old Track")).toHaveCount(0);
    await expect(page.locator(".sd-count")).toContainText("1 meeting");
    await page.getByText("Wyoming Downs").click();
    await page.getByRole("button", { name: "Open race 1" }).click();
    await page.getByRole("button", { name: "Result", exact: true }).click();
    await expect(page.getByRole("columnheader", { name: "Margin" })).toHaveCount(0);
    await expect(page.getByRole("columnheader", { name: "SP" })).toHaveCount(0);
    await expect(page.getByRole("dialog").getByText("First Horse")).toBeVisible();
    await expect(page.getByRole("dialog").getByText("A Rider")).toBeVisible();
  });
}
