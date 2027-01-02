import { expect, test, type Page } from "@playwright/test";

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function mockRaceList(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh")
      return json({ user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/ai/status") return json({ available: true });
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      const date = url.searchParams.get("from") ?? today();
      return json({
        from: date,
        to: url.searchParams.get("to") ?? date,
        partial: false,
        meetings: [
          {
            date,
            raceCode: "gallops",
            timezone: "America/Denver",
            track: "Turf Paradise",
            slug: "turf-paradise",
            country: "us",
            abandoned: false,
            races: [
              {
                number: 3,
                name: "Allowance Optional Claiming",
                distance: "1 1/16m",
                raceClass: "AOC",
                abandoned: false,
                startTime: `${date}T18:45:00Z`,
                timezone: "America/Denver",
                runners: 8,
                purse: 59000,
                claimingPrice: 62500,
                sexRestriction: "Fillies & Mares",
              },
              {
                number: 4,
                name: "Allowance Optional Claiming",
                distance: "1 1/16m",
                raceClass: "AOC",
                abandoned: false,
                startTime: `${date}T19:15:00Z`,
                timezone: "America/Denver",
                runners: 9,
                purse: 59000,
                claimingPrice: 62500,
                conditions: "FOR THREE YEAR OLDS AND UPWARD",
              },
              {
                number: 5,
                name: "Maiden Claiming",
                distance: "6f",
                raceClass: "MCL",
                abandoned: false,
                startTime: `${date}T19:45:00Z`,
                timezone: "America/Denver",
                runners: 7,
                purse: 22000,
                claimingPrice: 16000,
                conditions: "FOR FILLIES TWO YEARS OLD",
              },
              {
                number: 6,
                name: "Open Allowance",
                distance: "1m",
                raceClass: "ALW",
                abandoned: false,
                startTime: `${date}T20:15:00Z`,
                timezone: "America/Denver",
                runners: 8,
              },
            ],
          },
        ],
      });
    }
    return json({});
  });
}

test("race list cards show sex-restriction pills at 390x844 without overflow or overlap", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockRaceList(page);
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Turf Paradise/ }).first().click();

  const fillies = page.locator(".sd-ff-race-card").filter({ has: page.getByRole("button", { name: /R3 Allowance Optional Claiming/ }) });
  const openRace = page.locator(".sd-ff-race-card").filter({ has: page.getByRole("button", { name: /R4 Allowance Optional Claiming/ }) });
  const maiden = page.locator(".sd-ff-race-card").filter({ has: page.getByRole("button", { name: /R5 Maiden Claiming/ }) });
  const bare = page.locator(".sd-ff-race-card").filter({ has: page.getByRole("button", { name: /R6 Open Allowance/ }) });

  await expect(fillies.locator(".sd-sex-pill")).toHaveText("Fillies & Mares");
  await expect(fillies.locator(".sd-sex-pill")).toHaveClass(/is-female/);
  await expect(fillies).toContainText("Purse");
  await expect(fillies).toContainText("$59,000");
  await expect(fillies).toContainText("Claim");
  await expect(fillies).toContainText("$62,500");

  await expect(openRace.locator(".sd-sex-pill")).toHaveText("Open");
  await expect(openRace.locator(".sd-sex-pill")).not.toHaveClass(/is-female/);

  await expect(maiden.locator(".sd-sex-pill")).toHaveText("Fillies");
  await expect(maiden.locator(".sd-sex-pill")).toHaveClass(/is-female/);

  await expect(bare.locator(".sd-sex-pill")).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "no horizontal overflow").toBeLessThanOrEqual(0);

  for (const card of [fillies, openRace, maiden]) {
    const pill = await card.locator(".sd-sex-pill").boundingBox();
    const ai = await card.getByRole("button", { name: /AI Briefing/ }).boundingBox();
    const go = await card.locator(".sd-ff-go-btn").boundingBox();
    expect(pill && ai && go).toBeTruthy();
    expect(boxesOverlap(pill!, ai!), "sex pill vs AI button").toBe(false);
    expect(boxesOverlap(pill!, go!), "sex pill vs chevron").toBe(false);
    expect(pill!.x + pill!.width, "sex pill stays inside the 390px viewport").toBeLessThanOrEqual(390);
  }
});

test("Gulfstream Park cards keep sex pills for codes and Equibase conditions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh")
      return json({ user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/ai/status") return json({ available: true });
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      const date = url.searchParams.get("from") ?? today();
      return json({
        from: date,
        to: url.searchParams.get("to") ?? date,
        partial: false,
        meetings: [
          {
            date,
            raceCode: "gallops",
            timezone: "America/New_York",
            track: "Gulfstream Park",
            slug: "gulfstream-park",
            country: "us",
            abandoned: false,
            races: [
              {
                number: 1,
                name: "Gulfstream Fillies",
                distance: "6f",
                raceClass: "MSW",
                abandoned: false,
                startTime: `${date}T18:00:00Z`,
                timezone: "America/New_York",
                runners: 8,
                purse: 50000,
                sex_restriction: "F",
              },
              {
                number: 2,
                name: "Gulfstream Allowance",
                distance: "1m",
                raceClass: "AOC",
                abandoned: false,
                startTime: `${date}T18:30:00Z`,
                timezone: "America/New_York",
                runners: 9,
                purse: 59000,
                conditions: "FOR FILLIES AND MARES THREE YEARS OLD AND UPWARD WHICH HAVE NEVER WON TWO RACES",
              },
              {
                number: 3,
                name: "Gulfstream Sprint",
                distance: "6f",
                raceClass: "CLM",
                abandoned: false,
                startTime: `${date}T19:00:00Z`,
                timezone: "America/New_York",
                runners: 7,
                purse: 22000,
                claimingPrice: 16000,
                sexRestriction: "CG",
              },
              {
                number: 4,
                name: "Gulfstream Open",
                distance: "1 1/16m",
                raceClass: "AOC",
                abandoned: false,
                startTime: `${date}T19:30:00Z`,
                timezone: "America/New_York",
                runners: 8,
                purse: 59000,
                conditions: "FOR THREE YEAR OLDS AND UPWARD",
              },
            ],
          },
        ],
      });
    }
    return json({});
  });
  await page.goto("/stayblz-data");
  const track = page.getByRole("button", { name: /Gulfstream Park/ }).first();
  await track.click();

  const fillies = page.locator(".sd-ff-race-card").filter({ has: page.getByRole("button", { name: /R1 Gulfstream Fillies/ }) });
  const mares = page.locator(".sd-ff-race-card").filter({ has: page.getByRole("button", { name: /R2 Gulfstream Allowance/ }) });
  const colts = page.locator(".sd-ff-race-card").filter({ has: page.getByRole("button", { name: /R3 Gulfstream Sprint/ }) });
  const openRace = page.locator(".sd-ff-race-card").filter({ has: page.getByRole("button", { name: /R4 Gulfstream Open/ }) });

  await expect(fillies.locator(".sd-sex-pill")).toHaveText("Fillies");
  await expect(fillies.locator(".sd-sex-pill")).toHaveClass(/is-female/);
  await expect(mares.locator(".sd-sex-pill")).toHaveText("Fillies & Mares");
  await expect(mares.locator(".sd-sex-pill")).toHaveClass(/is-female/);
  await expect(colts.locator(".sd-sex-pill")).toHaveText("Colts & Geldings");
  await expect(openRace.locator(".sd-sex-pill")).toHaveText("Open");

  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /Gulfstream Park/ }).first().click();
  await expect(fillies.locator(".sd-sex-pill")).toHaveText("Fillies");
  await expect(mares.locator(".sd-sex-pill")).toHaveText("Fillies & Mares");
  await expect(colts.locator(".sd-sex-pill")).toHaveText("Colts & Geldings");
  await expect(openRace.locator(".sd-sex-pill")).toHaveText("Open");
});

async function mockGulfstreamMeetings(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh")
      return json({ user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/ai/status")
      return json({
        available: true,
        configured: true,
        subscribed: true,
        complimentary: true,
        hasConsent: true,
        hasPaymentMethod: true,
      });
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      const date = url.searchParams.get("from") ?? today();
      return json({
        from: date,
        to: url.searchParams.get("to") ?? date,
        partial: false,
        meetings: [
          {
            date,
            raceCode: "gallops",
            timezone: "America/New_York",
            track: "Gulfstream Park",
            slug: "gulfstream-park",
            country: "us",
            abandoned: false,
            races: [
              {
                number: 1,
                name: "Gulfstream Fillies",
                distance: "6f",
                raceClass: "MSW",
                abandoned: false,
                startTime: `${date}T18:00:00Z`,
                timezone: "America/New_York",
                runners: 8,
                purse: 50000,
                sex_restriction: "F",
              },
            ],
          },
        ],
      });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      const date = url.searchParams.get("date") ?? today();
      return json({
        form: {
          date,
          track: "Gulfstream Park",
          raceNumber: 1,
          raceName: "Gulfstream Fillies",
          distance: "6f",
          raceClass: "MSW",
          abandoned: false,
          startTime: `${date}T18:00:00Z`,
          timezone: "America/New_York",
          numberOfRunners: 8,
          runners: [],
        },
        predictions: null,
        results: null,
      });
    }
    if (path === "/api/ai/race-briefing") return json({ title: "Race overview", summary: "Fillies maiden.", sections: [] });
    return json({});
  });
}

async function openStayblzDataLink(page: Page, href: string) {
  await page.evaluate((next) => {
    window.history.pushState(window.history.state, "", next);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, href);
}

test("browser Forward reopens the Gulfstream meeting after in-app Back", async ({ page }) => {
  await mockGulfstreamMeetings(page);
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Gulfstream Park/ }).first().click();
  await expect(page.getByRole("button", { name: /R1 Gulfstream Fillies/ })).toBeVisible();
  await expect(page).toHaveURL(/meeting=/);

  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("button", { name: /Gulfstream Park/ }).first()).toBeVisible();
  await expect(page).not.toHaveURL(/meeting=/);

  await page.goForward();
  await expect(page).toHaveURL(/meeting=/);
  await expect(page.getByRole("button", { name: /R1 Gulfstream Fillies/ })).toBeVisible();
  await expect(page.locator(".sd-ff-race-panel")).toBeVisible();
});

test("a race briefing deep link still opens after in-app Back", async ({ page }) => {
  await mockGulfstreamMeetings(page);
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Gulfstream Park/ }).first().click();
  await expect(page.getByRole("button", { name: /R1 Gulfstream Fillies/ })).toBeVisible();

  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("button", { name: /Gulfstream Park/ }).first()).toBeVisible();

  const date = today();
  await openStayblzDataLink(
    page,
    `/stayblz-data?track=gulfstream-park&race=1&date=${date}&briefing=1`,
  );
  const dialog = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Briefing" })).toHaveAttribute("aria-pressed", "true");
});
