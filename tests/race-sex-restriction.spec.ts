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
