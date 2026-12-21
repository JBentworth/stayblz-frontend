import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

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

const today = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return parts;
};

const SHOTS = "/opt/cursor/artifacts";
const WIDTHS = [390, 768, 1280, 1440] as const;

const alert = {
  id: "aaaa0000-0000-4000-8000-000000000099",
  kind: "race_tune_in",
  category: "racing",
  chatKind: null,
  chatId: null,
  messageId: null,
  stableId: null,
  actorId: null,
  actorName: "Stayblz",
  group: false,
  title: "Lucky Star runs in 10 minutes",
  body: "Aqueduct Race 4 · post 3:10 PM. Tap for the entries.",
  emoji: null,
  attachment: null,
  count: 1,
  link: "",
  at: new Date().toISOString(),
  read: false,
};

function raceCard(date: string) {
  return {
    form: {
      date,
      track: "Aqueduct",
      raceNumber: 4,
      raceName: "Allowance",
      distance: "6f",
      condition: "Fast",
      weather: "Clear",
      raceClass: "ALLOWANCE",
      abandoned: false,
      startTime: `${date}T20:10:00Z`,
      timezone: "America/New_York",
      prizeMoney: "80000",
      numberOfRunners: 3,
      runners: [
        { number: 1, name: "Other Horse", jockey: "Irad Ortiz", trainer: "Chad Brown", weight: 122, claim: null, barrier: 1, age: 4, sex: "Gelding", sire: "Sire A", dam: "Dam A", careerPrizeMoney: null, form: "321", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
        { number: 2, name: "Lucky Star", jockey: "Joel Rosario", trainer: "Todd Pletcher", weight: 124, claim: null, barrier: 2, age: 5, sex: "Horse", sire: "Sire B", dam: "Dam B", careerPrizeMoney: null, form: "112", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
        { number: 3, name: "Third Runner", jockey: "Flavien Prat", trainer: "Bob Baffert", weight: 120, claim: null, barrier: 3, age: 3, sex: "Filly", sire: "Sire C", dam: "Dam C", careerPrizeMoney: null, form: "4", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
      ],
    },
    predictions: null,
    results: null,
  };
}

async function mock(page: Page, opts: { live?: boolean; flag?: boolean } = {}) {
  const day = today();
  const link = `/my-racing/tune-in?date=${day}&track=aqueduct&race=4&horse=Lucky+Star&code=gallops&country=us&tz=America%2FNew_York&name=Aqueduct`;
  alert.link = link;
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathName = url.pathname;
    if (pathName === "/api/auth/me" || pathName === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (pathName === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (pathName === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (pathName === "/api/features") return route.fulfill({ json: { raceTuneIn: opts.flag !== false } });
    if (pathName === "/api/notifications/settings")
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [{ key: "racing", label: "Racing you follow", description: "Entries and tune-in.", level: "all", default: "all", min: "off", ownSwitches: false }],
          push: { available: false, publicKey: null },
        },
      });
    if (pathName === "/api/notifications/alerts") return route.fulfill({ json: { items: [alert], unread: 1 } });
    if (pathName === "/api/messages/unread")
      return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [alert], alertsUnread: 1, now: new Date().toISOString() } });
    if (pathName === "/api/tv/status")
      return route.fulfill({
        json: opts.live
          ? {
              state: "live",
              title: "Aqueduct",
              startsAt: null,
              featured: false,
              live: [{ channelId: "UCaqueductLive00000001", channelName: "Aqueduct", track: "Aqueduct", videoId: "AQlive0001", title: "Race 4", startedAt: `${day}T19:00:00Z`, viewers: 40 }],
            }
          : { state: "off_air", live: [] },
      });
    if (pathName === "/api/tv/playback") return route.fulfill({ json: { kind: "embed", embedUrl: "https://www.youtube.com/embed/AQlive0001" } });
    if (pathName === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (pathName === "/api/my-racing/tune-in")
      return route.fulfill({
        json: {
          enabled: opts.flag !== false,
          items:
            opts.flag === false
              ? []
              : [{ horse: "Lucky Star", date: day, track: "Aqueduct", slug: "aqueduct", raceNumber: 4, startUtc: `${day}T20:10:00.000Z`, code: "gallops", country: "us", timezone: "America/New_York", watch: !!opts.live }],
        },
      });
    if (pathName === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [], limit: 300 } });
    if (pathName === "/api/my-racing/follows") return route.fulfill({ json: { follows: [] } });
    if (pathName === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (pathName === "/api/stayblz-data/formfav/meetings")
      return route.fulfill({
        json: {
          from: day,
          to: day,
          partial: false,
          meetings: [
            {
              date: day,
              raceCode: "gallops",
              timezone: "America/New_York",
              track: "Aqueduct",
              slug: "aqueduct",
              country: "us",
              abandoned: false,
              races: [{ number: 4, name: "Allowance", distance: "6f", raceClass: "ALLOWANCE", abandoned: false, startTime: `${day}T20:10:00Z`, timezone: "America/New_York", runners: 3 }],
            },
          ],
        },
      });
    if (pathName === "/api/stayblz-data/formfav/race") return route.fulfill({ json: raceCard(day) });
    return route.fulfill({ json: {} });
  });
}

async function shot(page: Page, name: string, width: number) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.screenshot({ path: path.join(SHOTS, `${name}-${width}.png`), fullPage: true });
}

test("tune-in notification, My racing, watch, and entries fallback", async ({ page }) => {
  await mock(page, { live: false, flag: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/my-racing");
  await expect(page.getByRole("heading", { name: "Tune in" })).toBeVisible();
  await expect(page.getByText("Lucky Star")).toBeVisible();
  await page.getByRole("button", { name: /Notifications/ }).click();
  await expect(page.getByRole("dialog", { name: "Notifications" }).getByText("Lucky Star runs in 10 minutes")).toBeVisible();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    if (!(await page.getByRole("dialog", { name: "Notifications" }).isVisible())) {
      await page.getByRole("button", { name: /Notifications/ }).click();
    }
    await expect(page.getByRole("dialog", { name: "Notifications" }).getByText("Lucky Star runs in 10 minutes")).toBeVisible();
    await shot(page, "tune-in-notification", width);
  }
  await page.keyboard.press("Escape");

  const day = today();
  const entries = `/stayblz-data?from=${day}&to=${day}&date=${day}&track=aqueduct&race=4&highlight=Lucky+Star&code=gallops&country=us&tz=America%2FNew_York`;
  await page.goto(alert.link);
  await expect(page).toHaveURL(/\/stayblz-data/);
  await expect(page.getByText("Your horse")).toBeVisible();
  await expect(page.getByText("Other Horse")).toBeVisible();
  await expect(page.getByText("Third Runner")).toBeVisible();
  for (const width of WIDTHS) {
    await page.goto(entries);
    await expect(page.getByText("Your horse")).toBeVisible();
    await shot(page, "tune-in-entries", width);
  }

  await mock(page, { live: true, flag: true });
  await page.goto(alert.link);
  await expect(page).toHaveURL(/\/tv\?/);
  await expect(page.getByText("Lucky Star")).toBeVisible();
  for (const width of WIDTHS) {
    await page.goto(`/tv?live=UCaqueductLive00000001&stream=UCaqueductLive00000001&track=Aqueduct&race=4&highlight=Lucky+Star`);
    await expect(page.getByText("Your horse")).toBeVisible();
    await shot(page, "tune-in-watch", width);
  }
});

test("flag off hides the My racing tune-in panel", async ({ page }) => {
  await mock(page, { flag: false });
  await page.goto("/my-racing");
  await expect(page.getByRole("heading", { name: "My racing" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tune in" })).toHaveCount(0);
});

test("a broken tune-in link is not a blank page", async ({ page }) => {
  await mock(page);
  await page.goto("/my-racing/tune-in");
  await expect(page.getByRole("heading", { name: "Tune in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to My racing" })).toBeVisible();
});
