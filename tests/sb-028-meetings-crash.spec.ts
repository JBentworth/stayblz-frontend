import { expect, test, type Page } from "@playwright/test";

const user = {
  id: "u-sb028",
  email: "jason@stayblz.com",
  name: "Jason Berry",
  role: "admin",
  username: "jason",
  displayName: "Jason Berry",
};

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function goodMeeting(date: string) {
  return {
    date,
    raceCode: "gallops",
    timezone: "America/New_York",
    track: "Parx Racing",
    slug: "parx-racing",
    country: "us",
    abandoned: false,
    races: [
      {
        number: 1,
        name: "Claiming",
        distance: "6f",
        raceClass: "CLM",
        abandoned: false,
        startTime: `${date}T18:00:00Z`,
        timezone: "America/New_York",
        runners: 8,
      },
    ],
  };
}

function brokenMeetings(date: string) {
  return {
    from: date,
    to: date,
    partial: true,
    meetings: [
      { ...goodMeeting(date), races: undefined },
      {
        date,
        raceCode: "gallops",
        timezone: "America/New_York",
        track: "Gulfstream Park",
        slug: "gulfstream-park",
        country: "us",
        abandoned: false,
        races: [null, { number: 2, name: "Allowance", distance: 1200, raceClass: 4, startTime: `${date}T19:00:00Z`, runners: 7 }],
      },
      goodMeeting(date),
    ],
  };
}

async function signIn(page: Page, meetingsForCall: (call: number) => unknown) {
  let meetingsCalls = 0;
  await page.addInitScript((u) => {
    localStorage.setItem("stayblz.token", "dev-token");
    localStorage.setItem("stayblz.sessionHint", "in");
    localStorage.setItem("stayblz.userSnapshot", JSON.stringify(u));
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.clear();
  }, user);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user });
    if (path === "/api/features") return json({ entriesAhead: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      meetingsCalls += 1;
      return json(meetingsForCall(meetingsCalls));
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/tv/status") return json({ state: "off", live: [] });
    return json({});
  });
}

async function expectMeetingsPage(page: Page) {
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByText("Parx Racing").first()).toBeVisible();
}

test("SB-028: cold load and reload survive a meetings payload the list cannot trust", async ({ page }) => {
  const date = today();
  await signIn(page, () => brokenMeetings(date));
  await page.goto("/stayblz-data");
  await expect(page.getByText("Loading meetings…")).toHaveCount(0, { timeout: 8_000 });
  await expectMeetingsPage(page);
  await expect(page.getByText("Gulfstream Park").first()).toBeVisible();

  await page.getByText("Gulfstream Park").first().click();
  await expect(page.getByText("Allowance")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);

  await page.goto("/stayblz-data");
  await expectMeetingsPage(page);

  await page.reload();
  await expectMeetingsPage(page);
});

test("SB-028: a later meetings refresh with a broken payload does not crash the page", async ({ page }) => {
  const date = today();
  await signIn(page, (call) =>
    call <= 2
      ? { from: date, to: date, partial: false, meetings: [goodMeeting(date)] }
      : brokenMeetings(date),
  );
  await page.goto("/stayblz-data");
  await expectMeetingsPage(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByText("Parx Racing").first()).toBeVisible();
});
