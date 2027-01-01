import { expect, test, type Page } from "@playwright/test";

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "jason",
  displayName: "Jason Berry",
  role: "admin",
  platformRole: "admin",
  profile: {
    firstName: "Jason",
    lastName: "Berry",
    country: "US",
    racingRole: "owner",
    communityRoles: ["owner"],
    organisation: "",
    city: "",
    bio: "",
  },
};

const barn = { id: "stable-1", name: "Berry Barn", role: "owner" };

async function signIn(page: Page, profile: typeof user.profile = user.profile) {
  const signedIn = { ...user, profile };
  await page.addInitScript(
    ({ account, stable }) => {
      localStorage.setItem("stayblz.session", "1");
      localStorage.setItem("stayblz.session.user", JSON.stringify(account));
      localStorage.setItem("stayblz.theme", "light");
      localStorage.setItem("stayblz.account-owner", account.id);
      localStorage.setItem(`stayblz.stables.${account.id}`, JSON.stringify([stable]));
    },
    { account: signedIn, stable: barn },
  );
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return json({ user: signedIn, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ entriesAhead: true, catalogLookup: true, catalogAnyHorse: true });
    if (path === "/api/workspaces") return json({ stables: [barn] });
    if (path === "/api/auction/sales") {
      return json({
        sales: [{ id: "keeneland-sep", name: "September Yearling Sale", houseName: "Keeneland", breed: "TB", startDate: "2027-09-13", endDate: "2027-09-25", hipCount: 12, when: "upcoming" }],
      });
    }
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return json({
        meetings: [{ date: "2027-01-01", raceCode: "gallops", track: "Parx Racing", slug: "parx-racing", country: "us", races: [{ number: 1, name: "Claiming", distance: "6f", raceClass: "CLM", runners: 8 }] }],
      });
    }
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    return json({});
  });
}

async function expectOpen(page: Page, heading: string | RegExp) {
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: heading, exact: typeof heading === "string" })).toBeVisible();
}

test("SB-064: cold load and reload open auctions, account, Stayblz Data, and an unknown URL", async ({ page }) => {
  await signIn(page);
  const routes: Array<[string, string | RegExp]> = [
    ["/auctions", "Auctions"],
    ["/account", "Profile"],
    ["/stayblz-data", /Entries/],
    ["/no-such-stayblz-page-sb064", "This page isn't on the card"],
  ];
  for (const [path, heading] of routes) {
    await page.goto(path);
    await expectOpen(page, heading);
    await page.reload();
    await expectOpen(page, heading);
  }
});

test("SB-064: a barn account whose saved racing role is not text still opens every signed-in route", async ({ page }) => {
  await signIn(page, { ...user.profile, racingRole: 7 as unknown as string });
  for (const [path, heading] of [
    ["/auctions", "Auctions"],
    ["/account", "Profile"],
    ["/stayblz-data", /Entries/],
    ["/no-such-stayblz-page-sb064", "This page isn't on the card"],
  ] as Array<[string, string | RegExp]>) {
    await page.goto(path);
    await expectOpen(page, heading);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  }
});
