import { expect, test, type Page, type Route } from "@playwright/test";

const member = {
  id: "member-paper",
  username: "member",
  displayName: "Racing Member",
  role: "member",
  profile: { firstName: "Racing", lastName: "Member", country: "US", racingRole: "fan" },
};

const fan = {
  ...member,
  id: "member-fan",
  profile: { firstName: "Fay", lastName: "Fan", country: "US", racingRole: "racing_fan" },
};

const DISCLAIMER =
  "Stayblz paper-ticket coaching is for educational and entertainment purposes only. It is not financial, investment, or gambling advice.";

async function seed(page: Page, user: typeof member, ua?: string) {
  if (ua) {
    await page.addInitScript((token) => {
      Object.defineProperty(navigator, "userAgent", { get: () => token });
    }, ua);
  }
  await page.addInitScript((cached) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(cached));
    localStorage.setItem("stayblz.account-owner", cached.id);
  }, user);
}

function meetings() {
  return {
    from: "2026-12-29",
    to: "2026-12-29",
    partial: false,
    meetings: [
      {
        date: "2026-12-29",
        raceCode: "gallops",
        timezone: "America/New_York",
        track: "Sam Houston Race Park",
        slug: "sam-houston-race-park",
        country: "us",
        abandoned: false,
        races: [{ number: 1, name: "Allowance", abandoned: false, startTime: "2026-12-29T18:00:00Z", timezone: "America/New_York", runners: 2 }],
      },
    ],
  };
}

const raceSnapshot = {
  race: { date: "2026-12-29", track: "Sam Houston Race Park", raceNumber: 1, raceCode: "gallops", country: "us", modelVersion: "stayblz-test" },
  math: {
    oddsSource: "morning_line",
    probabilitiesMissing: false,
    oddsMissing: false,
    notes: ["Tote odds are not on file. Morning-line prices are used only where they were published."],
    runners: [
      {
        program: "1",
        name: "She's a Twelve Gauge",
        scratched: false,
        winProb: 0.32,
        placeProb: 0.55,
        morningLine: "5-1",
        toteOdds: null,
        oddsUsed: "5-1",
        overlay: true,
        underlay: false,
        winEv: 0.92,
        missing: [],
      },
      {
        program: "2",
        name: "Market Street Dancer",
        scratched: false,
        winProb: null,
        placeProb: null,
        morningLine: null,
        toteOdds: null,
        oddsUsed: null,
        overlay: null,
        underlay: null,
        winEv: null,
        missing: ["win probability", "odds"],
      },
    ],
  },
  disclaimer: DISCLAIMER,
  paperOnly: true,
};

async function mockApis(
  page: Page,
  options: { flag?: boolean; schemaPending?: boolean; ackRequired?: boolean; user?: typeof member; backendAbsent?: boolean } = {},
) {
  const user = options.user ?? member;
  let ackRequired = options.ackRequired !== false;
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") return json({ paperTicketCoach: options.flag === true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/ai/status") return json({ available: false });
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/notifications/settings") return json({ enabled: false });
    if (path === "/api/dashboard/growth") {
      return json({
        checklist: {
          dismissed: false,
          steps:
            user.profile.racingRole === "racing_fan"
              ? [
                  { id: "profile", label: "Finish your profile", completed: true, href: "/account" },
                  { id: "enable_alerts", label: "Turn on alerts", completed: false, href: "/account/notifications" },
                  { id: "share_or_invite", label: "Share a race or invite someone", completed: false, href: "/dashboard" },
                ]
              : [],
        },
      });
    }
    if (path === "/api/onboarding/personas" || path === "/api/onboarding/persona") {
      if (options.backendAbsent) return json({ error: "Route not found.", code: "route_not_found" }, 404);
    }
    if (path === "/api/onboarding/personas") {
      return json({
        personas: [
          { id: "racing_fan", label: "Racing Fan", racingRole: "racing_fan", ownsHorses: false, needsBarn: false, needsHorseSetup: false, summary: "Follow racing, paper tickets, and results. No barn and no horse setup." },
          { id: "owner", label: "Owner", racingRole: "owner", ownsHorses: true, needsBarn: false, needsHorseSetup: true, summary: "Keep your own horses and racing notes." },
        ],
      });
    }
    if (path === "/api/onboarding/persona") return json({ persona: user.profile.racingRole === "racing_fan" ? "racing_fan" : null, racingRole: user.profile.racingRole, schemaPending: false });
    if (path === "/api/stayblz-data/formfav/meetings") return json(meetings());
    if (path === "/api/stayblz-data/formfav/overview") {
      return json({ today: "2026-12-29", building: false, tracks: [], counts: {}, upcoming: [], results: [], stakes: { upcoming: [], results: [] }, leaders: { horses: [], jockeys: [], trainers: [] }, inForm: [] });
    }
    if (path.startsWith("/api/paper-tickets")) {
      if (options.flag !== true) return json({ error: "Route not found.", code: "route_not_found" }, 404);
      if (path === "/api/paper-tickets/status") {
        return json({
          enabled: true,
          schemaPending: options.schemaPending === true,
          ackRequired,
          ackVersion: "paper-ticket-ack-2027-01-04",
          ackText: "I understand Stayblz paper-ticket coaching is educational and entertainment content only.",
          disclaimer: DISCLAIMER,
          paperOnly: true,
          bankroll: ackRequired ? null : { startingCents: 100000, currentCents: 98000, kellyFraction: 0.25 },
        });
      }
      if (options.schemaPending) return json({ error: "Paper-ticket coaching is not on this database yet.", code: "schema_pending" }, 503);
      if (path === "/api/paper-tickets/ack" && method === "POST") {
        ackRequired = false;
        return json({ ackVersion: "paper-ticket-ack-2027-01-04", accepted: true });
      }
      if (ackRequired && path !== "/api/paper-tickets/ack") return json({ error: "Accept the acknowledgment.", code: "ack_required" }, 403);
      if (path === "/api/paper-tickets/race") return json(raceSnapshot);
      if (path === "/api/paper-tickets/analyze" || path === "/api/paper-tickets/coach") {
        return json({
          ...raceSnapshot,
          betType: "win",
          selections: ["1"],
          probability: 0.32,
          decimalOdds: 6,
          ev: 0.92,
          kelly: { stakeCents: 2500, bankrollCents: 98000, reason: "Fractional Kelly uses 0.25 of full Kelly, then caps the paper stake at 5% of bankroll." },
          coaching:
            path === "/api/paper-tickets/coach"
              ? {
                  explanation: "Number 1 is an overlay on the morning line. This is a simulated paper ticket.",
                  structure: { betType: "win", selections: ["1"], stakeCents: 2500, why: "Overlay with a stored price." },
                  usedAi: false,
                  suggestionId: "sug-1",
                }
              : undefined,
        });
      }
      if (path === "/api/paper-tickets" && method === "POST") {
        return json({ ticket: { id: "t1", betType: "win", status: "open", stakeCents: 2500, track: "Sam Houston Race Park", raceDate: "2026-12-29", raceNumber: 1, selections: ["1"], roi: null } }, 201);
      }
      if (path === "/api/paper-tickets") return json({ tickets: [{ id: "t1", betType: "win", status: "hit", stakeCents: 2500, roi: 0.25, track: "Sam Houston Race Park", raceNumber: 1, selections: ["1"] }], paperOnly: true });
      if (path === "/api/paper-tickets/stats") {
        return json({
          hitRate: 100,
          roi: 0.25,
          gradedTickets: 1,
          openTickets: 0,
          byBetType: { win: { tickets: 1, hits: 1, roi: 0.25 } },
          bankroll: { startingCents: 100000, currentCents: 110500, kellyFraction: 0.25 },
          streak: { kind: "hit", length: 1 },
          disclaimer: DISCLAIMER,
        });
      }
      if (path === "/api/paper-tickets/grade") return json({ graded: 1 });
    }
    return json({});
  });
}

test("flag off hides ticket coach from nav and the route", async ({ page }) => {
  await seed(page, member);
  await mockApis(page, { flag: false });
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Ticket coach" })).toHaveCount(0);
  await page.goto("/paper-tickets");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
});

test("native iOS shell hides simulated paper-ticket coaching even when the flag is on", async ({ page }) => {
  await seed(page, member, "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 StayblziOSApp");
  await mockApis(page, { flag: true, ackRequired: false });
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Ticket coach" })).toHaveCount(0);
  await page.goto("/paper-tickets");
  await expect(page.getByTestId("paper-ticket-page")).toHaveCount(0);
});

test("schema_pending is shown without invented tickets", async ({ page }) => {
  await seed(page, member);
  await mockApis(page, { flag: true, schemaPending: true, ackRequired: true });
  await page.goto("/paper-tickets");
  await expect(page.getByTestId("paper-ticket-disclaimer")).toContainText("educational and entertainment purposes only");
  await expect(page.getByTestId("paper-ticket-disclaimer")).toContainText("1-800-GAMBLER");
  await expect(page.getByTestId("paper-ticket-schema-pending")).toBeVisible();
});

test("acknowledgment, overlays, missing data, coaching, paper ticket, and history", async ({ page }) => {
  await seed(page, member);
  await mockApis(page, { flag: true, ackRequired: true });
  await page.goto("/paper-tickets");
  await expect(page.getByTestId("paper-ticket-ack")).toBeVisible();
  await expect(page.getByTestId("paper-ticket-disclaimer")).toContainText("solely responsible");
  await page.getByLabel("I understand and want to use simulated paper tickets.").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByTestId("paper-ticket-coach")).toBeVisible();
  await page.getByTestId("paper-ticket-coach").getByLabel("Track").selectOption({ index: 1 });
  await expect(page.getByText("She's a Twelve Gauge")).toBeVisible();
  await expect(page.locator(".pt-picked")).toHaveText("Sam Houston Race Park");
  await expect(page.getByRole("button", { name: "Open race" })).toHaveCount(0);
  await expect(page.getByText("Overlay", { exact: true })).toBeVisible();
  await expect(page.getByText("Win Missing")).toBeVisible();
  await expect(page.getByText("M/L Missing")).toBeVisible();
  await page.getByRole("button", { name: /She's a Twelve Gauge/ }).click();
  await page.getByRole("button", { name: "Coach this ticket" }).click();
  await expect(page.getByTestId("paper-ticket-numbers")).toContainText("0.920");
  await expect(page.getByTestId("paper-ticket-coaching")).toContainText("simulated paper ticket");
  await page.getByRole("button", { name: "Log paper ticket" }).click();
  await expect(page.getByText("Paper ticket logged. No real-money wager was placed.")).toBeVisible();
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByTestId("paper-ticket-history")).toContainText("100.0%");
  await expect(page.getByTestId("paper-ticket-history")).toContainText("+25.0%");
  await expect(page.getByTestId("paper-ticket-disclaimer").first()).toContainText("ncpgambling.org");
});

test("Racing Fan onboarding skips barn and horse setup", async ({ page }) => {
  await seed(page, { ...member, profile: { firstName: "Fay", lastName: "Fan", country: "", racingRole: "" } });
  await mockApis(page, { flag: true, user: { ...member, profile: { firstName: "Fay", lastName: "Fan", country: "", racingRole: "" } } });
  await page.goto("/welcome");
  await expect(page.getByTestId("persona-racing_fan")).toBeVisible();
  await page.getByTestId("persona-racing_fan").click();
  await expect(page.getByText("Racing Fan needs no barn and no horse setup.")).toBeVisible();
  await expect(page.getByText("paper ticket")).toHaveCount(0);
  await expect(page.getByText("when it is on")).toHaveCount(0);
  await expect(page.getByLabel("Stable, farm or organisation")).toHaveCount(0);
});

test("backend absent leaves welcome unchanged and hides Racing Fan", async ({ page }) => {
  await seed(page, { ...member, profile: { firstName: "Fay", lastName: "Fan", country: "", racingRole: "" } });
  await mockApis(page, { flag: false, backendAbsent: true, user: { ...member, profile: { firstName: "Fay", lastName: "Fan", country: "", racingRole: "" } } });
  await page.goto("/welcome");
  await expect(page.getByTestId("persona-racing_fan")).toHaveCount(0);
  await expect(page.getByLabel("Your main role in racing")).toBeVisible();
  await expect(page.getByRole("option", { name: "Racing Fan", exact: true })).toHaveCount(0);
  await expect(page.getByText("paper ticket")).toHaveCount(0);
});

test("phone coach layout keeps long names and tags readable at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed(page, member);
  await mockApis(page, { flag: true, ackRequired: false });
  await page.goto("/paper-tickets");
  await page.getByTestId("paper-ticket-coach").getByLabel("Track").selectOption({ index: 1 });
  await expect(page.getByText("She's a Twelve Gauge")).toBeVisible();
  await expect(page.locator(".pt-picked")).toHaveText("Sam Houston Race Park");
  const tag = page.locator(".pt-tag").first();
  const meta = page.locator(".pt-meta").first();
  const tagBox = await tag.boundingBox();
  const metaBox = await meta.boundingBox();
  expect(tagBox && metaBox && tagBox.y + tagBox.height <= metaBox.y + 1).toBeTruthy();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBeFalsy();
});

test("Racing Fan Getting Started skips Follow a horse", async ({ page }) => {
  await seed(page, fan);
  await mockApis(page, { flag: true, user: fan, ackRequired: false });
  await page.goto("/dashboard");
  await expect(page.getByText("Follow a horse")).toHaveCount(0);
  await expect(page.getByText("Add a horse")).toHaveCount(0);
  await expect(page.getByText("Share a race or invite someone")).toBeVisible();
});
