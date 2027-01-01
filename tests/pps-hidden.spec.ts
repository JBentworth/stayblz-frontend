import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Ada Owner",
  role: "member",
  email: "ada@example.test",
  emailVerified: true,
  profile: { firstName: "Ada", lastName: "Owner", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
};

const horse = {
  id: "horse-hidden-pps",
  name: "Hidden Flag Horse",
  breed: "Thoroughbred",
};

const HIDDEN = [
  "/pps",
  "/pps/",
  "/entries",
  "/results",
  "/statistics",
  "/stakes",
  "/speed-figures",
  "/betting",
  "/racing-records",
  "/racing/",
];

async function mockApp(page: Page, signedIn: boolean) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return signedIn ? route.fulfill({ json: { user: member } }) : route.fulfill({ status: 401, json: { error: "Sign in" } });
    }
    if (path === "/api/features") return route.fulfill({ json: { nominationsCalendar: true, searchUpcomingEntries1223: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path.startsWith("/api/public/horses/") || path.startsWith("/api/horses/")) {
      return route.fulfill({ json: { horse, starts: [], workouts: [] } });
    }
    if (path.startsWith("/api/public/racing/races/")) {
      return route.fulfill({ json: { race: { number: 3 }, day: { date: "2026-12-31" }, track: { name: "Belmont Park" } } });
    }
    if (path.startsWith("/api/public/racing/days/")) {
      return route.fulfill({ json: { day: { date: "2026-12-31", track: { name: "Belmont Park" } } } });
    }
    return route.fulfill({ json: {} });
  });
}

async function hiddenHrefs(page: Page) {
  return page.locator("a[href]").evaluateAll(
    (nodes, prefixes) =>
      nodes
        .map((node) => (node as HTMLAnchorElement).getAttribute("href") || "")
        .filter((href) => {
          const path = href.split(/[?#]/, 1)[0];
          return prefixes.some((prefix) => path === prefix.replace(/\/$/, "") || path.startsWith(prefix));
        }),
    HIDDEN,
  );
}

async function expectNoHiddenLinks(page: Page) {
  await expect.poll(() => hiddenHrefs(page)).toEqual([]);
  await expect(page.getByRole("link", { name: "Past performances", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "PPs", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Speed figures", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Betting", exact: true })).toHaveCount(0);
}

test("hidden racing routes leave no dead links on the main pages", async ({ page }) => {
  await mockApp(page, true);
  await page.setViewportSize({ width: 1280, height: 900 });

  for (const path of ["/", "/dashboard", "/stayblz-data", "/workouts", "/h/horse-hidden-pps", "/faq", "/welcome", "/account"]) {
    await page.goto(path);
    await expectNoHiddenLinks(page);
  }

  await page.goto("/stayblz-data");
  await expect(page.getByRole("button", { name: "Greyhounds" })).toHaveCount(0);

  await page.goto("/dashboard");
  const search = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await search.fill("Hidden Flag");
  await expect(page.locator("#gx-suggest")).toBeVisible();
  await expectNoHiddenLinks(page);

  await page.goto("/stayblz-data?date=2026-12-31&track=belmont&race=1");
  await expectNoHiddenLinks(page);
});

test("old racing URLs redirect and public pages hide the retired links", async ({ page }) => {
  await mockApp(page, false);
  await page.goto("/");
  await expectNoHiddenLinks(page);
  await page.goto("/faq");
  await expectNoHiddenLinks(page);

  await mockApp(page, true);
  const redirects: [string, RegExp][] = [
    ["/pps", /\/stayblz-data\/entries/],
    ["/pps/by-track", /\/stayblz-data\/entries/],
    ["/entries?date=2026-12-31&track=Belmont", /\/stayblz-data\/entries\?.*date=2026-12-31/],
    ["/results?date=2026-12-31", /\/stayblz-data\/results\?.*date=2026-12-31/],
    ["/statistics", /\/stayblz-data\/entries\?.*tab=stats/],
    ["/stakes", /\/nominations\?.*tab=shop/],
    ["/speed-figures", /\/stayblz-data\/entries/],
    ["/betting", /\/stayblz-data\/entries/],
    ["/racing-records/racecards", /\/stayblz-data\/entries/],
    ["/racing-records/workouts", /\/workouts/],
    ["/racing/horses/horse-hidden-pps", /\/h\/horse-hidden-pps/],
    ["/racing/people/person-1", /\/stayblz-data\/entries\?.*tab=stats/],
    ["/racing/races/race-1", /\/stayblz-data\/entries\?.*date=2026-12-31/],
    ["/racing/days/day-1", /\/stayblz-data\/entries\?.*date=2026-12-31/],
  ];
  for (const [from, to] of redirects) {
    await page.goto(from);
    await expect(page).toHaveURL(to);
  }
  await page.goto("/workouts");
  await expect(page).toHaveURL(/\/workouts/);
  await expectNoHiddenLinks(page);
});

test("robots and sitemap leave hidden racing routes out", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  const text = await robots.text();
  expect(text).toContain("Disallow: /pps");
  expect(text).toContain("Disallow: /entries");
  expect(text).toContain("Disallow: /speed-figures");
  expect(text).toContain("Disallow: /betting");
  const sitemap = await request.get("/sitemap.xml");
  const xml = await sitemap.text();
  expect(xml).not.toContain("/pps");
  expect(xml).not.toContain("/entries");
  expect(xml).not.toContain("/stakes");
});
