import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
  profile: { firstName: "Racing", lastName: "Member", racingRole: "owner" },
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayOffset = (n: number) => iso(new Date(Date.now() + n * 86_400_000));
const RECENT = dayOffset(-6);
const LAST_YEAR = `${Number(dayOffset(0).slice(0, 4)) - 1}-12-18`;

const start = (date: string, position: number, track: string, slug: string) => ({
  date,
  track,
  slug,
  position,
  raceNumber: 10,
  code: "gallops",
  country: "us",
  timezone: "America/Chicago",
  fieldSize: 9,
});

const watch = {
  building: false,
  updatedAt: new Date().toISOString(),
  horses: [
    {
      key: "race:gallops|chiringo",
      name: "Chiringo",
      linked: true,
      raceData: { name: "Chiringo", code: "gallops" },
      coverImageId: null,
      lists: [{ kind: "personal", id: "v-chiringo", source: "formfav" }],
      race: {
        starts: 0,
        wins: 0,
        places: 0,
        trainer: null,
        jockey: null,
        lastStart: start(RECENT, 3, "Oaklawn Park", "oaklawn-park"),
        nextEntry: null,
        recent: [],
        fromHistory: true,
      },
    },
    {
      key: "race:gallops|royal post",
      name: "Royal Post",
      linked: true,
      raceData: { name: "Royal Post", code: "gallops" },
      coverImageId: null,
      lists: [{ kind: "personal", id: "v-royal", source: "formfav" }],
      race: {
        starts: 0,
        wins: 0,
        places: 0,
        trainer: null,
        jockey: null,
        lastStart: start(LAST_YEAR, 1, "Oaklawn Park", "oaklawn-park"),
        nextEntry: null,
        recent: [],
        fromHistory: true,
      },
    },
  ],
};

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/features") return json({});
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") {
      return json({
        today: dayOffset(0),
        building: false,
        updatedAt: null,
        tracks: [],
        upcoming: [],
        results: [],
        stakes: { upcoming: [], results: [] },
        leaders: { horses: [], jockeys: [], trainers: [] },
        inForm: [],
      });
    }
    if (path === "/api/my-racing/race-watch") return json(watch);
    if (path === "/api/public/racing-overview") return json({ sections: { notes: [] } });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
}

test("Your horses counts a recent last start inside 30 days and shows the year on older runs", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const horses = page.locator("#your-horses");
  await expect(horses.getByRole("link", { name: "Chiringo" })).toBeVisible();
  const chiringo = horses.locator("li").filter({ hasText: "Chiringo" });
  await expect(chiringo.getByText("No runs in the last 30 days")).toHaveCount(0);
  await expect(chiringo.getByText(/Oaklawn Park/)).toBeVisible();
  const royal = horses.locator("li").filter({ hasText: "Royal Post" });
  await expect(royal.getByText("No runs in the last 30 days (last run from Stayblz history).")).toBeVisible();
  await expect(royal.getByText(new RegExp(LAST_YEAR.slice(0, 4)))).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/your-horses-30-day-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await horses.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/your-horses-30-day-390.png`, fullPage: true, animations: "disabled" });
});
