import { expect, test, type Page } from "@playwright/test";

const consentText = "I agree Stayblz bills Stayblz AI at $19/month for 100 runs, then $0.25 a run. I can cancel anytime.";

function aiStatus(extra: Record<string, unknown> = {}) {
  return {
    available: true,
    configured: true,
    subscribed: true,
    complimentary: true,
    hasConsent: true,
    hasPaymentMethod: true,
    consentVersion: "2026-12-18",
    consentText,
    priceCents: 1900,
    includedRuns: 100,
    overageCents: 25,
    usage: { used: 2, included: 100, remaining: 98, overage: 0, cycle: "Dec 2026", byFeature: [] },
    ...extra,
  };
}

const meeting = {
  date: "2026-12-18",
  raceCode: "gallops",
  timezone: "America/Chicago",
  track: "Remington Park",
  slug: "remington-park",
  country: "us",
  abandoned: false,
  races: [
    {
      number: 1,
      name: "Maiden Claiming",
      distance: "6f",
      raceClass: "Maiden Claiming",
      abandoned: false,
      startTime: "2026-12-18T19:00:00Z",
      timezone: "America/Chicago",
      runners: 8,
      surface: "Dirt",
    },
  ],
};

const structuredBrief = {
  headline: "Remington Park, race 1",
  raceOverview: {
    setup: "Maiden claiming sprint on dirt with eight runners.",
    keyAngle: "Lone speed inside.",
    pace: "The 3 should control the pace.",
  },
  projectedOrder: [
    { place: 1, program: "3", horseName: "Papered Mare", role: "Top Pick", why: "Best last race at this class." },
    { place: 2, program: "1", horseName: "Night Wire", role: "Primary Threat", why: "Presses the pace from the inside." },
    { place: 3, program: "5", horseName: "Dusty Halo", role: "Closer", why: "Needs a pace collapse." },
    { place: 4, program: "2", horseName: "Cold Snap", role: "Live longshot", why: "Fits if the top three duel." },
  ],
  runners: [
    {
      program: "3",
      horseName: "Papered Mare",
      sire: "Khozan",
      dam: "April Rain",
      jockey: "A Rider",
      trainer: "B Trainer",
      formRead: "Won last time at this class.",
      history: { earnings: "$42,000", record: "4-1-1-0", blackType: "Stakes placed", sales: "Sold $18,000 as a yearling", fitness: "Works sharp" },
      connections: { trainerWinPct: 18, trainerItmPct: 41, jockeyWinPct: 22, jockeyItmPct: 49, comboNote: "Hits at 27% together." },
      bloodstock: {
        sireName: "Khozan",
        sireStudFee: "$7,500",
        damName: "April Rain",
        broodmareSire: "Ghostzapper",
        salesData: "Sold $18,000 as a yearling",
        blackTypeFamily: "Dam is stakes placed",
        firstDamHistory: "April Rain won twice and produced one winner.",
      },
    },
    {
      program: "1",
      horseName: "Night Wire",
      sire: "Into Mischief",
      dam: "Quiet Night",
      jockey: "C Rider",
      trainer: "D Trainer",
      formRead: "Lacked room last time.",
    },
  ],
  betStructures: [
    { kind: "Win / Place", ticket: "$6 Win 3", rationale: "Top pick on the lead.", riskLevel: "moderate" },
    { kind: "Exacta", ticket: "3-1", rationale: "Speed exacta.", riskLevel: "higher" },
    { kind: "Trifecta / Exotics", ticket: "3-1-5", rationale: "Use the closer underneath.", riskLevel: "higher" },
  ],
  valueAngles: ["Lone speed inside is the price angle."],
  watchouts: ["Past performances are not on file yet."],
  modelTrackRecord: { gradedRaces: 12, topPickWinPct: 25, top3ItmPct: 58 },
};

async function install(page: Page, entitled: boolean, briefing: Record<string, unknown> | null = null, theme: "light" | "dark" = "light") {
  const runs: { path: string; body: unknown }[] = [];
  await page.addInitScript((nextTheme) => localStorage.setItem("stayblz.theme", nextTheme), theme);
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/ai/status") {
      return route.fulfill({
        json: entitled ? aiStatus() : aiStatus({ complimentary: false, subscribed: false, hasConsent: false }),
      });
    }
    if (path === "/api/ai/usage") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return route.fulfill({
        json: {
          from: "2026-12-18",
          to: "2026-12-20",
          partial: false,
          meetings: [
            meeting,
            { date: "2026-12-19", raceCode: "gallops", timezone: "America/Los_Angeles", track: "Los Alamitos", slug: "los-alamitos", country: "us", abandoned: false, races: [{ number: 6, name: "Allowance", distance: "320m", raceClass: "Allowance", abandoned: false, startTime: null, timezone: "America/Los_Angeles", runners: 2 }] },
            { date: "2026-12-20", raceCode: "gallops", timezone: "America/Los_Angeles", track: "Los Alamitos", slug: "los-alamitos", country: "us", abandoned: false, races: [{ number: 8, name: "Race 8", distance: "320m", raceClass: "Allowance", abandoned: false, startTime: null, timezone: "America/Los_Angeles", runners: 2 }] },
          ],
        },
      });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({
        json: {
          form: {
            date: "2026-12-18",
            track: "Remington Park",
            raceNumber: 1,
            raceName: "Maiden Claiming",
            distance: "6f",
            raceClass: "Maiden Claiming",
            surface: "Dirt",
            numberOfRunners: 8,
            startTime: "2026-12-18T19:00:00Z",
            timezone: "America/Chicago",
            runners: [],
          },
          predictions: null,
          results: null,
        },
      });
    }
    if (path === "/api/ai/race-briefing" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      runs.push({ path, body });
      const payload = briefing ?? {
        headline: "Remington Park, race 1",
        briefing: "Maiden Claiming is the race on the card.",
        angles: ["Eight runners were on the card"],
        notChecked: ["no horse was named"],
      };
      if (body.factsOnly === true) {
        return route.fulfill({
          json: { ...payload, factsOnly: true, source: "stored_facts", fallback: true, fallbackNote: "This view uses the stored race facts. The full briefing can follow." },
        });
      }
      return route.fulfill({ json: payload });
    }
    return route.fulfill({ json: {} });
  });
  return runs;
}

async function drawerFits(page: Page) {
  const box = await page.evaluate(() => {
    const doc = document.documentElement;
    const small: string[] = [];
    const nodes = document.querySelectorAll<HTMLElement>(".ai-drawer button, .ai-drawer a, .ai-page button, .ai-page a");
    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.width < 44 || rect.height < 44) small.push(`${el.innerText.replace(/\s+/g, " ").trim().slice(0, 48)} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, small };
  });
  expect(box.overflow, box.small.join("\n")).toBeLessThanOrEqual(1);
  expect(box.small, box.small.join("\n")).toEqual([]);
}

test("a race already on the page briefs itself, with no fields to fill in", async ({ page }) => {
  const runs = await install(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ai?tool=race-briefing&race=Maiden%20Claiming&raceNumber=1&track=Remington%20Park&date=2026-12-18&distance=6f&runners=8");
  const work = page.locator(".ai-work");
  await expect(page.getByRole("heading", { name: "Race Briefing" })).toBeVisible();
  await expect(work.locator("input, textarea")).toHaveCount(0);
  await expect(work.getByRole("button", { name: "Run Stayblz AI" })).toHaveCount(0);
  await expect(page.getByText("Maiden Claiming · Remington Park · Race 1 · Dec 18, 2026")).toBeVisible();
  await expect(page.getByText("Maiden Claiming is the race on the card.")).toBeVisible();
  await expect(page.getByText("This can take a little while.")).toHaveCount(0);
  await expect(page.locator(".ai-result .ai-pill", { hasText: "Not checked" })).toHaveCount(0);
  await expect(page.getByText("no horse was named")).toBeVisible();
  await expect.poll(() => runs.length).toBe(2);
  expect(runs[0].body).toMatchObject({
    trackName: "Remington Park",
    raceDate: "2026-12-18",
    raceNumber: 1,
    mode: "pre_race",
    factsOnly: true,
  });
  expect(runs[1].body).toMatchObject({
    trackName: "Remington Park",
    raceDate: "2026-12-18",
    raceNumber: 1,
    mode: "pre_race",
  });
  expect(runs[1].body).not.toHaveProperty("factsOnly");
  expect(JSON.stringify(runs[0].body)).not.toContain("horseName");
  await expect(page.getByRole("dialog", { name: "Race Briefing" })).not.toContainText("$");
  await drawerFits(page);
});

test("the race briefing page lists published races when nothing was opened from a card", async ({ page }) => {
  const runs = await install(page, true);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.goto("/ai?tool=race-briefing");
    await expect(page).toHaveURL(/\/stayblz-data/);
    await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
    const race = page.getByRole("button", { name: "AI Briefing for Race 1" });
    await expect(race).toBeVisible();
    await drawerFits(page);
    if (width === 1440) {
      await race.click();
      await expect(page.getByText("Maiden Claiming is the race on the card.")).toBeVisible();
      await expect.poll(() => runs.length).toBe(2);
      expect(runs[0].body).toMatchObject({ trackName: "Remington Park", raceNumber: 1, raceDate: "2026-12-18", mode: "pre_race" });
    }
  }
});

test("entries and results opens the brief from the race already on the row", async ({ page }) => {
  const runs = await install(page, true);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/stayblz-data");
    await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
    const brief = page.locator(".sd-ff-race-card").getByRole("button", { name: "AI Briefing for Race 1" });
    await expect(brief).toBeVisible();
    await expect(brief).toHaveAttribute("aria-label", "AI Briefing for Race 1");
    const box = await page.evaluate(() => {
      const doc = document.documentElement;
      const button = document.querySelector(".sd-ff-race .ai-launch.is-brief");
      const card = button?.closest(".sd-ff-race-card");
      const rect = button?.getBoundingClientRect();
      const cardRect = card?.getBoundingClientRect();
      return {
        overflow: doc.scrollWidth - doc.clientWidth,
        height: rect?.height ?? 0,
        inside: !!(rect && cardRect && rect.left >= cardRect.left - 0.5 && rect.right <= cardRect.right + 0.5 && rect.top >= cardRect.top - 0.5 && rect.bottom <= cardRect.bottom + 0.5),
      };
    });
    expect(box.overflow).toBeLessThanOrEqual(1);
    expect(box.height).toBeGreaterThanOrEqual(40);
    expect(box.inside).toBeTruthy();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data");
  await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
  await page.getByRole("button", { name: "AI Briefing for Race 1" }).click();
  await expect(page.getByRole("dialog", { name: "Race Briefing" })).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Race Briefing" });
  await expect(dialog.locator("input, textarea")).toHaveCount(0);
  await expect(dialog.getByText("Maiden Claiming · Remington Park · Race 1 · Dec 18, 2026")).toBeVisible();
  await expect(dialog.getByText("Maiden Claiming is the race on the card.")).toBeVisible();
  await expect(dialog).not.toContainText("$");
  await expect.poll(() => runs.length).toBe(2);
  expect(runs[0].body).toMatchObject({ factsOnly: true });
  expect(runs[1].body).toMatchObject({
    trackName: "Remington Park",
    raceDate: "2026-12-18",
    raceNumber: 1,
    mode: "pre_race",
    form: { raceName: "Maiden Claiming", distance: "6f", raceClass: "Maiden Claiming", runners: 8, surface: "Dirt" },
  });
});

test("a structured briefing shows overview, order, runners, connections, bets, and disclosure", async ({ page }) => {
  await install(page, true, structuredBrief);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.goto("/stayblz-data");
    await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
    await page.getByRole("button", { name: "AI Briefing for Race 1" }).click();
    const dialog = page.getByRole("dialog", { name: "Race Briefing" });
    await expect(dialog.getByText("Race overview", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Pace setup", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Lone speed inside.")).toBeVisible();
    await expect(dialog.getByText("Projected order", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Top Pick", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Primary Threat", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Live longshot", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Papered Mare").first()).toBeVisible();
    await expect(dialog.getByText("Khozan x April Rain")).toBeVisible();
    await expect(dialog.getByText("Trainer win")).toBeVisible();
    await expect(dialog.getByText("18%")).toBeVisible();
    await expect(dialog.getByText("Jockey ITM")).toBeVisible();
    await expect(dialog.getByText("Earnings $42,000")).toBeVisible();
    await expect(dialog.getByText("Runners", { exact: true })).toBeVisible();
    const family = dialog.getByText("Papered Mare").locator("xpath=ancestor::article[1]").getByText("Breeding & Family");
    await expect(family).toBeVisible();
    await expect(dialog.getByText("Stud fee $7,500")).toBeVisible();
    await expect(dialog.getByText("Dam is stakes placed")).toBeVisible();
    await expect(dialog.getByText("April Rain won twice and produced one winner.")).toBeVisible();
    await expect(dialog.getByText("Night Wire").first()).toBeVisible();
    await expect(dialog.getByText("Night Wire").locator("xpath=ancestor::article[1]")).not.toContainText("Breeding & Family");
    await expect(dialog.getByText("Value angles", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Lone speed inside is the price angle.")).toBeVisible();
    await expect(dialog.getByText("Bet structures", { exact: true })).toBeVisible();
    await expect(dialog.getByText("$6 Win 3")).toBeVisible();
    await expect(dialog.getByText("Moderate risk")).toBeVisible();
    await expect(dialog.getByText("Watchouts", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Past performances are not on file yet.")).toBeVisible();
    await expect(dialog.getByText("Model track record")).toBeVisible();
    await expect(dialog.getByText("Graded races")).toBeVisible();
    await expect(dialog.getByText("For entertainment and informational purposes only")).toBeVisible();
    await expect(dialog.getByText("Night Wire").locator("xpath=ancestor::article[1]")).not.toContainText("Trainer win");
    await expect(dialog.locator("details, summary, select")).toHaveCount(0);
    await drawerFits(page);
    const drawer = await page.locator(".ai-drawer.is-brief").boundingBox();
    if (width >= 1280) expect(drawer?.width ?? 0).toBeGreaterThan(700);
    await page.getByRole("button", { name: "Close", exact: true }).click();
  }
});

test("a structured briefing stays readable in dark mode at each width", async ({ page }) => {
  await install(page, true, structuredBrief, "dark");
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.goto("/stayblz-data");
    await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
    await page.getByRole("button", { name: "AI Briefing for Race 1" }).click();
    const dialog = page.getByRole("dialog", { name: "Race Briefing" });
    await expect(dialog.getByText("Race overview", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Pace setup", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Projected order", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Runners", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Bet structures", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Model track record")).toBeVisible();
    await expect(dialog.getByText("Stud fee $7,500")).toBeVisible();
    await drawerFits(page);
    await page.getByRole("button", { name: "Close", exact: true }).click();
  }
});

test("an older summary briefing still renders", async ({ page }) => {
  await install(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ai?tool=race-briefing&race=Maiden%20Claiming&raceNumber=1&track=Remington%20Park&date=2026-12-18");
  await expect(page.getByText("Maiden Claiming is the race on the card.")).toBeVisible();
  await expect(page.getByText("Eight runners were on the card").first()).toBeVisible();
  await expect(page.getByText("For entertainment and informational purposes only")).toBeVisible();
  await drawerFits(page);
});

test("the race detail briefing button opens the same structured drawer", async ({ page }) => {
  await install(page, true, structuredBrief, "dark");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
  await page.getByRole("button", { name: /Maiden Claiming/ }).click();
  const raceDialog = page.getByRole("dialog", { name: "Remington Park race 1" });
  await raceDialog.getByRole("button", { name: "Briefing" }).click();
  await expect(raceDialog.getByText("Race overview", { exact: true })).toBeVisible();
  await expect(raceDialog.getByText("$6 Win 3")).toBeVisible();
  await drawerFits(page);
});

test("an unnamed race shows the race number once", async ({ page }) => {
  await install(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ai?tool=race-briefing&horse=Got%20You%20Figured&race=Race%208&raceNumber=8&track=Los%20Alamitos&date=2026-12-20");
  const line = page.locator(".ai-brief-context");
  await expect(line).toHaveText("Got You Figured · Race 8 · Los Alamitos · Dec 20, 2026");
  await expect(page.getByText("Race 8 · Los Alamitos · Race 8")).toHaveCount(0);
});

test("Virtual Stayblz opens a briefing whose header shows the race number once", async ({ page }) => {
  const runs: { path: string; body: unknown }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/ai/status") return route.fulfill({ json: aiStatus() });
    if (path === "/api/ai/usage") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/my-racing/virtual") {
      return route.fulfill({
        json: {
          horses: [
            {
              id: "horse-1",
              source: "formfav",
              name: "Got You Figured",
              breed: "Thoroughbred",
              sex: "gelding",
              foaledYear: 2020,
              color: "Bay",
              sire: "Apollitical Jess",
              dam: "Blingx",
              trainer: "J. Gonzalez",
              ownerName: "",
              location: "",
              notes: "",
              addedBy: "member",
              canRemove: true,
              formfav: { name: "Got You Figured", code: "gallops" },
              createdAt: "",
              updatedAt: "",
              counts: { workouts: 0, races: 0, sales: 0, notes: 0 },
              lastEntry: null,
              live: null,
              race: {
                starts: 38,
                wins: 1,
                places: 3,
                nextEntry: { date: "2026-12-20", track: "Los Alamitos", slug: "los-alamitos", country: "us", code: "gallops", timezone: "America/Los_Angeles", raceNumber: 8, startTime: null },
              },
            },
          ],
          limit: 300,
        },
      });
    }
    if (path === "/api/my-racing/follows") return route.fulfill({ json: { follows: [] } });
    if (path === "/api/ai/race-briefing" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      runs.push({ path, body });
      return route.fulfill({ json: body.factsOnly === true ? { ...structuredBrief, factsOnly: true, source: "stored_facts", fallback: true } : structuredBrief });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/my-racing?tab=virtual");
  const card = page.locator(".vs-hub-card").filter({ hasText: "Got You Figured" });
  await expect(card.getByRole("button", { name: "AI Race Briefing" })).toBeVisible();
  await card.getByRole("button", { name: "AI Race Briefing" }).click();
  const dialog = page.getByRole("dialog", { name: "Race Briefing" });
  await expect(dialog.locator(".ai-brief-context")).toHaveText("Got You Figured · Race 8 · Los Alamitos · Dec 20, 2026");
  await expect(dialog.getByText("Race 8 · Los Alamitos · Race 8")).toHaveCount(0);
  await expect(dialog.getByText("Race overview", { exact: true })).toBeVisible();
  await expect.poll(() => runs.length).toBe(2);
  expect(runs[0].body).toMatchObject({ horseName: "Got You Figured", trackName: "Los Alamitos", raceNumber: 8, raceDate: "2026-12-20", factsOnly: true });
  expect(runs[1].body).toMatchObject({ horseName: "Got You Figured", trackName: "Los Alamitos", raceNumber: 8, raceDate: "2026-12-20" });
});

test("a slow briefing keeps a waiting state, then Try again after a timeout sends one more request", async ({ page }) => {
  let posts = 0;
  let release: (() => void) | null = null;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/ai/status") return route.fulfill({ json: aiStatus() });
    if (path === "/api/ai/usage") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return route.fulfill({
        json: {
          from: "2026-12-20",
          to: "2026-12-20",
          partial: false,
          meetings: [{ date: "2026-12-20", raceCode: "gallops", timezone: "America/Los_Angeles", track: "Los Alamitos", slug: "los-alamitos", country: "us", abandoned: false, races: [{ number: 8, name: "Allowance", distance: "320m", raceClass: "Allowance", abandoned: false, startTime: null, timezone: "America/Los_Angeles", runners: 2 }] }],
        },
      });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({
        json: {
          form: {
            date: "2026-12-20",
            track: "Los Alamitos",
            raceNumber: 8,
            raceName: "Allowance",
            distance: "320m",
            raceClass: "Allowance",
            surface: "Dirt",
            numberOfRunners: 2,
            startTime: null,
            timezone: "America/Los_Angeles",
            runners: [
              { number: 1, name: "Jo Lee", jockey: "Oscar Andrade Jr", trainer: "Elena Andrade", scratched: false },
              { number: 4, name: "Got You Figured", jockey: "A Rider", trainer: "J. Gonzalez", scratched: false },
            ],
          },
          predictions: null,
          results: null,
        },
      });
    }
    if (path === "/api/ai/race-briefing" && method === "POST") {
      const body = route.request().postDataJSON() as { factsOnly?: boolean };
      posts += 1;
      if (body.factsOnly === true) {
        return route.fulfill({
          json: { ...structuredBrief, factsOnly: true, source: "stored_facts", fallback: true, fallbackNote: "This view uses the stored race facts. The full briefing can follow." },
        });
      }
      if (posts === 2) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return route.fulfill({ status: 504, json: { error: "Stayblz is taking too long to answer. Please try again in a moment." } });
      }
      return route.fulfill({ json: structuredBrief });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ai?tool=race-briefing&horse=Got%20You%20Figured&raceNumber=8&track=Los%20Alamitos&date=2026-12-20");
  await expect(page.getByText("Showing stored race facts while Stayblz AI writes the full briefing")).toBeVisible();
  await expect(page.getByText("This view uses the stored race facts. The full briefing can follow.")).toHaveCount(0);
  await expect(page.getByText("stored-fact briefing")).toHaveCount(0);
  await expect(page.locator(".ai-result").getByText("Not checked")).toHaveCount(0);
  await expect(page.locator(".ai-brief-crest")).toBeVisible();
  await expect(page.getByText("Building your race briefing…")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Remington Park, race 1" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(async () => page.evaluate(() => {
    const header = document.querySelector(".gx-header")?.getBoundingClientRect();
    const wait = document.querySelector(".ai-brief-wait")?.getBoundingClientRect();
    if (!header || !wait || wait.top < header.bottom) return false;
    return ![...document.querySelectorAll(".gx-pagebar a, .gx-pagebar button, .ai-page h1, .ai-page p, .ai-page h2, .ai-page h3, .ai-page button, .ai-page span")].some((node) => {
      const box = node.getBoundingClientRect();
      if (box.height < 2 || box.bottom <= 1 || box.top >= header.bottom - 1) return false;
      return !(box.top >= header.top && box.bottom <= header.bottom);
    });
  })).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".ai-brief-wait.is-compact")).toBeVisible();
  await expect(page.locator(".ai-brief-orb")).toBeVisible();
  await expect(page.getByText("This can take a little while.")).toHaveCount(0);
  await expect.poll(async () => {
    const waitBox = await page.locator(".ai-brief-wait.is-compact").boundingBox();
    const factsBox = await page.getByText("Showing stored race facts while Stayblz AI writes the full briefing").boundingBox();
    const tabbar = await page.locator(".gx-tabbar").boundingBox();
    if (!waitBox || !factsBox || !tabbar) return false;
    return waitBox.y > 48 && waitBox.y + waitBox.height < tabbar.y && factsBox.y + factsBox.height < tabbar.y;
  }).toBe(true);
  await expect(page.getByText("Race overview", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect.poll(() => posts).toBe(2);
  release?.();
  await expect(page.getByRole("alert")).toContainText("taking too long");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Showing stored race facts while Stayblz AI writes the full briefing")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Race overview", { exact: true })).toBeVisible();
  await expect(page.getByText("Showing stored race facts while Stayblz AI writes the full briefing")).toHaveCount(0);
  expect(posts).toBeGreaterThan(2);
});

test("the briefing heading stays put when the full briefing replaces the stored facts", async ({ page }) => {
  let release: (() => void) | null = null;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/ai/status") return route.fulfill({ json: aiStatus() });
    if (path === "/api/ai/usage") return route.fulfill({ json: aiStatus().usage });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return route.fulfill({ json: { from: "2026-12-18", to: "2026-12-18", partial: false, meetings: [meeting] } });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({ json: { form: { date: "2026-12-18", track: "Remington Park", raceNumber: 1, raceName: "Maiden Claiming", distance: "6f", raceClass: "Maiden Claiming", surface: "Dirt", numberOfRunners: 8, startTime: "2026-12-18T19:00:00Z", timezone: "America/Chicago", runners: [] }, predictions: null, results: null } });
    }
    if (path === "/api/ai/race-briefing" && method === "POST") {
      const body = route.request().postDataJSON() as { factsOnly?: boolean };
      if (body.factsOnly === true) {
        return route.fulfill({
          json: { ...structuredBrief, factsOnly: true, source: "stored_facts", fallback: true, fallbackNote: "This view uses the stored race facts. The full briefing can follow." },
        });
      }
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return route.fulfill({ json: structuredBrief });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/ai?tool=race-briefing&raceNumber=1&track=Remington%20Park&date=2026-12-18");
  await expect(page.locator(".ai-brief-crest")).toBeVisible();
  await expect(page.getByText("Building your race briefing…")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Remington Park, race 1" })).toBeVisible();
  await expect(page.locator(".ai-result").getByText("Not checked")).toHaveCount(0);
  const headingBefore = await page.locator(".ai-result h3").evaluate((node) => node.getBoundingClientRect().top);
  release?.();
  await expect(page.getByText("Key angle")).toBeVisible();
  await expect(page.locator(".ai-result").getByText("Not checked")).toHaveCount(0);
  await expect.poll(async () => {
    const headingAfter = await page.locator(".ai-result h3").evaluate((node) => node.getBoundingClientRect().top);
    return Math.abs(headingAfter - headingBefore);
  }).toBeLessThan(80);
});

test("an empty briefing response is shown as a miss, not a blank card", async ({ page }) => {
  await install(page, true, {});
  await page.goto("/ai?tool=race-briefing&raceNumber=1&track=Remington%20Park&date=2026-12-18");
  await expect(page.getByText("Stayblz AI returned no briefing. Nothing was added.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.locator(".ai-result")).toHaveCount(0);
});

const storedFactBrief = {
  headline: "Los Alamitos, race 6",
  summary: "Stored facts for this allowance.",
  raceOverview: "Los Alamitos race 6 allowance at 320m.",
  paceScenario: "Two on-pace runners are on file.",
  postTimeLocal: "Sat, Dec 19, 8:05 PM PST",
  fallback: true,
  fallbackNote: "This briefing uses the stored race facts.",
  projectedOrder: [{ rank: 1, programNumber: "1", horseName: "Jo Lee", role: "Top Pick", why: "Won last start on file." }],
  runners: [
    {
      programNumber: "1",
      horseName: "Jo Lee",
      sire: "Valiant Hero",
      dam: "Cr Sugar N Spice",
      jockey: "Oscar Andrade Jr",
      trainer: "Elena Andrade",
      form: "7331X",
      last20: "2639X17245X2X31417331X",
      weight: 57,
      runningStyle: "P",
      morningLine: "5-2",
      brief: "Recent form 7331X. Last Start Winner.",
      connections: { trainerWinPct: 18, trainerItmPct: 41, jockeyWinPct: 22, jockeyItmPct: 49 },
      badgeDetails: [{ label: "Last Start Winner", detail: "Won last start" }],
      considerations: [
        { name: "Recent form", applied: true, note: "recent form 7331X" },
        { name: "Pace", applied: true, note: "on-pace presser runner" },
      ],
      bloodstock: { sireName: "Valiant Hero", damName: "Cr Sugar N Spice", broodmareSire: "Favorite Cartel", salesData: "Sold as a yearling", blackTypeFamily: "Dam is a winner", firstDamHistory: "Cr Sugar N Spice produced one winner.", secondDamHistory: "", highEarningFamily: "", sireStudFee: "Not on file" },
      age: 5,
      sex: "Gelding",
      history: {
        record: { starts: 18, wins: 4, seconds: 3, thirds: 2 },
        earnings: "$42,000",
        starts: [{ raceDate: "2026-12-01", trackName: "Los Alamitos", raceNumber: 1, finish: 1, distance: "320m" }],
        workouts: [{ workDate: "2026-12-14", distance: "320m", time: "17.2" }],
      },
    },
    {
      programNumber: "4",
      horseName: "Got You Figured",
      jockey: "A Rider",
      trainer: "J. Gonzalez",
      form: "211",
      morningLine: "8-1",
      brief: "Jockey A Rider.",
      history: { record: { starts: 6, wins: 2, seconds: 1, thirds: 0 } },
    },
  ],
  sections: [
    { label: "Pace setup", body: "Two on-pace runners are on file." },
    { label: "Horse history", body: "Jo Lee: Form 7331X. 2026-12-01 Los Alamitos race 1 finish 1" },
    { label: "Trainer and jockey", body: "Jo Lee: trainer Elena Andrade. jockey Oscar Andrade Jr." },
    { label: "Breeding and family", body: "Jo Lee: Valiant Hero x Cr Sugar N Spice" },
  ],
  betStructures: [{ type: "Win / Place Key", ticket: "1 Jo Lee", rationale: "Top stored contender." }],
};

test("stored runner facts, new sections, and a stored-fact fallback render at each width", async ({ page }) => {
  await install(page, true, storedFactBrief);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.goto("/ai?tool=race-briefing&horse=Jo%20Lee&raceNumber=6&track=Los%20Alamitos&date=2026-12-19");
    await expect(page.locator(".ai-brief-context")).toHaveText("Jo Lee · Allowance · Los Alamitos · Race 6 · Dec 19, 2026");
    await expect(page.getByText("This briefing uses the stored race facts.")).toBeVisible();
    await expect(page.getByText("Post Sat, Dec 19, 9:05 PM MST")).toBeVisible();
    await expect(page.getByText("Pace setup", { exact: true })).toBeVisible();
    await expect(page.getByText("Two on-pace runners.")).toBeVisible();
    await expect(page.getByText("Won last start.")).toBeVisible();
    await expect(page.getByText("on file")).toHaveCount(0);
    await expect(page.getByText("Horse history", { exact: true })).toBeVisible();
    await expect(page.getByText("Jo Lee: Form 7331X. Dec 1, 2026, Los Alamitos race 1, finished 1st")).toBeVisible();
    await expect(page.getByText("Trainer and jockey", { exact: true })).toBeVisible();
    await expect(page.getByText("Breeding and family", { exact: true })).toHaveCount(0);
    const card = page.locator("article.ai-brief-card").filter({ hasText: "Jo Lee" }).filter({ hasText: "Record 18-4-3-2" });
    await expect(card.getByText("Record 18-4-3-2")).toBeVisible();
    await expect(card.getByText("Recent form 7331X. Last Start Winner.")).toBeVisible();
    await expect(card.getByText("Form 7331X", { exact: true })).toHaveCount(0);
    await expect(card.getByText("Last starts Dec 1, 2026, Los Alamitos race 1, finished 1st, 320m")).toBeVisible();
    await expect(card.getByText("Last 20 3 · 9 · X · 1 · 7 · 2 · 4 · 5 · X · 2 · X · 3 · 1 · 4 · 1 · 7 · 3 · 3 · 1 · X")).toBeVisible();
    await expect(card.getByText("Weight 57")).toBeVisible();
    await expect(card.getByText("On-pace presser", { exact: true })).toBeVisible();
    await expect(card.getByText("Morning line 5/2")).toBeVisible();
    await expect(card.getByText("5yo Gelding")).toBeVisible();
    await expect(card.getByText("Earnings $42,000")).toBeVisible();
    await expect(card.getByText("Workouts Dec 14, 2026, 320m, 17.2")).toBeVisible();
    await expect(page.getByText("A Rider")).toHaveCount(0);
    const second = page.locator("article.ai-brief-card").filter({ hasText: "Got You Figured" });
    await expect(second.getByText("J. Gonzalez")).toBeVisible();
    await expect(second.getByText("Record 6-2-1-0")).toBeVisible();
    await expect(second.getByText("Morning line 8/1")).toBeVisible();
    await expect(card.getByText("Oscar Andrade Jr · Elena Andrade")).toBeVisible();
    await expect(card.getByText("Last Start Winner: Won last start")).toHaveCount(0);
    await expect(card.getByText("recent form 7331X", { exact: true })).toHaveCount(0);
    await expect(card.getByText("on-pace presser runner", { exact: true })).toHaveCount(0);
    await expect(card.getByText("Considerations", { exact: true })).toHaveCount(0);
    await expect(page.getByText("[object Object]")).toHaveCount(0);
    await expect(card.getByText("Breeding & Family")).toBeVisible();
    await expect(card.getByText("Sold as a yearling")).toBeVisible();
    await expect(card.getByText("Cr Sugar N Spice produced one winner.")).toBeVisible();
    await expect(card.locator(".ai-brief-family dt").filter({ hasText: /^Sire$/ })).toBeVisible();
    await expect(card.getByText("Sire & stud fee")).toHaveCount(0);
    await expect(card.getByText("Stud fee Not on file")).toHaveCount(0);
    if (width === 390) {
      await card.getByText("Jockey ITM").scrollIntoViewIfNeeded();
      const overlap = await page.evaluate(() => {
        const ask = document.querySelector(".ai-ask")?.getBoundingClientRect();
        const box = [...document.querySelectorAll(".ai-brief-stats li")].find((el) => el.textContent?.includes("Jockey ITM"))?.getBoundingClientRect();
        if (!ask) return false;
        if (!box) return true;
        return !(ask.right <= box.left || ask.left >= box.right || ask.bottom <= box.top || ask.top >= box.bottom);
      });
      expect(overlap).toBeFalsy();
      await page.locator(".ai-brief-disclosure").scrollIntoViewIfNeeded();
      const disclosureCovered = await page.evaluate(() => {
        const ask = document.querySelector(".ai-ask")?.getBoundingClientRect();
        const note = document.querySelector(".ai-brief-disclosure")?.getBoundingClientRect();
        if (!ask) return false;
        if (!note) return true;
        return !(ask.right <= note.left || ask.left >= note.right || ask.bottom <= note.top || ask.top >= note.bottom);
      });
      expect(disclosureCovered).toBeFalsy();
    }
    await drawerFits(page);
  }
});

test("a stored-fact fallback in an error body is shown as a briefing", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/ai/status") return route.fulfill({ json: aiStatus() });
    if (path === "/api/ai/usage") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return route.fulfill({ json: { from: "2026-12-19", to: "2026-12-19", partial: false, meetings: [{ date: "2026-12-19", raceCode: "gallops", timezone: "America/Los_Angeles", track: "Los Alamitos", slug: "los-alamitos", country: "us", abandoned: false, races: [{ number: 6, name: "Allowance", distance: "320m", raceClass: "Allowance", abandoned: false, startTime: null, timezone: "America/Los_Angeles", runners: 2 }] }] } });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({ json: { form: { date: "2026-12-19", track: "Los Alamitos", raceNumber: 6, raceName: "Allowance", distance: "320m", raceClass: "Allowance", surface: "", numberOfRunners: 2, startTime: null, timezone: "America/Los_Angeles", runners: [] }, predictions: null, results: null } });
    }
    if (path === "/api/ai/race-briefing" && method === "POST") {
      return route.fulfill({ status: 503, json: { error: "Stayblz AI couldn't finish that. Try again.", ...storedFactBrief } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/ai?tool=race-briefing&raceNumber=6&track=Los%20Alamitos&date=2026-12-19");
  await expect(page.getByText("This briefing uses the stored race facts.")).toBeVisible();
  await expect(page.getByText("Record 18-4-3-2")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("the Stayblz crest loader shows while the briefing is still being written", async ({ page }) => {
  let releaseFacts: (() => void) | null = null;
  let releaseFull: (() => void) | null = null;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/ai/status") return route.fulfill({ json: aiStatus() });
    if (path === "/api/ai/usage") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return route.fulfill({ json: { from: "2026-12-18", to: "2026-12-18", partial: false, meetings: [meeting] } });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({ json: { form: { date: "2026-12-18", track: "Remington Park", raceNumber: 1, raceName: "Maiden Claiming", distance: "6f", raceClass: "Maiden Claiming", surface: "Dirt", numberOfRunners: 8, startTime: "2026-12-18T19:00:00Z", timezone: "America/Chicago", runners: [] }, predictions: null, results: null } });
    }
    if (path === "/api/ai/race-briefing" && method === "POST") {
      const body = route.request().postDataJSON() as { factsOnly?: boolean };
      if (body.factsOnly === true) {
        await new Promise<void>((resolve) => {
          releaseFacts = resolve;
        });
        return route.fulfill({
          json: { ...structuredBrief, factsOnly: true, source: "stored_facts", fallback: true, fallbackNote: "This view uses the stored race facts. The full briefing can follow." },
        });
      }
      await new Promise<void>((resolve) => {
        releaseFull = resolve;
      });
      return route.fulfill({ json: structuredBrief });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ai?tool=race-briefing&raceNumber=1&track=Remington%20Park&date=2026-12-18");
  const wait = page.locator(".ai-brief-wait:not(.is-compact)");
  await expect(wait).toBeVisible();
  await expect(wait.locator(".ai-brief-crest")).toBeVisible();
  await expect(wait.getByText("Reading race card & stored form…")).toBeVisible();
  await expect(wait.locator(".ai-brief-skel-card")).toHaveCount(2);
  await expect(page.getByText("Writing the race briefing")).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/race-brief-loading-390.png", fullPage: true });
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(wait.locator(".ai-brief-crest")).toBeVisible();
  await drawerFits(page);
  releaseFacts?.();
  await expect(page.getByText("Showing stored race facts while Stayblz AI writes the full briefing")).toBeVisible();
  await expect(page.locator(".ai-brief-wait.is-compact")).toBeVisible();
  await expect(page.locator(".ai-brief-wait.is-compact .ai-brief-crest")).toBeVisible();
  await expect(page.getByText("Race overview", { exact: true })).toBeVisible();
  releaseFull?.();
  await expect(page.getByText("Value angles", { exact: true })).toBeVisible();
  await expect(page.getByText("Watchouts", { exact: true })).toBeVisible();
  await expect(page.getByText("Model track record")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/race-brief-loaded-390.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByText("Projected order", { exact: true })).toBeVisible();
  await expect(page.getByText("Bet structures", { exact: true })).toBeVisible();
  await drawerFits(page);
  await page.screenshot({ path: "/opt/cursor/artifacts/race-brief-loaded-1440.png", fullPage: true });
});

test("a member who has not agreed does not get a briefing", async ({ page }) => {
  const runs = await install(page, false);
  await page.goto("/ai?tool=race-briefing&raceNumber=1&track=Remington%20Park&date=2026-12-18");
  await expect(page).toHaveURL(/\/stayblz-data/);
  await expect(page.getByText("Maiden Claiming is the race on the card.")).toHaveCount(0);
  expect(runs).toEqual([]);
});
