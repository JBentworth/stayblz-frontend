import { expect, test } from "@playwright/test";
import { dayLabel, sourceLinkLabel } from "../src/nominations/format";
import { displayTrackName, photoSrc } from "../src/nominations/HubPhoto";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const CHURCHILL = {
  id: "churchill-downs",
  name: "Churchill Downs (race track)",
  city: "Louisville",
  state: "KY",
  surfaces: ["dirt", "turf"],
  photo: {
    url: "/nominations/tracks/churchill-downs.webp",
    credit: "Ted Liggett",
    creditUrl: "https://commons.wikimedia.org/wiki/File:Churchill_Downs_-_Louisville_Kentucky.jpg",
    licence: "CC BY-SA 4.0",
    takedown: false,
  },
  nextRaceDays: [{ date: "2026-12-18", name: "Churchill Downs", slug: "churchill-downs", country: "us", code: "gallops" }],
  website: "https://www.churchilldowns.com/",
  racingOffice: null,
  horsemen: "https://www.churchilldowns.com/horsemen/",
  conditionBook: "https://www.churchilldowns.com/wp-content/uploads/sites/3/2026/10/RACE-2277_2026-Fall-Meet-Condition-Book_FINAL_nc32.pdf",
  stallApplication: null,
  stakes: "https://www.churchilldowns.com/wp-content/uploads/sites/3/2026/09/Fall-Stakes.pdf",
  association: "https://nationalhbpa.com/kentucky-hbpa/",
  bookkeeper: "https://www.churchilldowns.com/wp-content/uploads/sites/3/2024/10/Horsemens-Bookkeeper-1-v4_1.pdf",
  phone: "+15026364400",
  sources: { city: "https://en.wikipedia.org/wiki/Churchill_Downs", state: "https://en.wikipedia.org/wiki/Churchill_Downs", surfaces: null },
  upcomingStakes: [{ id: "race-clark", name: "Clark Stakes", deadlines: [{ id: "d1", label: "Nomination", dueOn: "2026-12-20" }] }],
  lastVerified: "2026-12-17",
  contacts: [
    {
      role: "racing-office",
      name: "Racing secretary",
      phone: "+15026364410",
      email: "racing@churchilldowns.com",
      address: "700 Central Ave, Louisville, KY 40208",
      hours: "Weekdays 8am–4pm",
      sourceUrl: "https://www.churchilldowns.com/horsemen/",
      lastVerified: "2026-12-01",
    },
    { role: "stall-superintendent", name: "Stall office", phone: "+15026364411" },
    { role: "vet", fax: "+15026364412" },
    { role: "security" },
    { role: "backstretch", name: null, phone: null },
    { role: "clockers", name: "Clocker stand", phone: "+15026364413" },
  ],
};

const KEENELAND = {
  id: "keeneland",
  name: "Keeneland",
  city: null,
  state: "KY",
  surfaces: null,
  photo: {
    url: "/nominations/tracks/churchill-downs.webp",
    credit: "Should stay hidden",
    creditUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg",
    licence: "CC BY 4.0",
    takedown: true,
  },
  nextRaceDays: [],
  website: "https://www.keeneland.com/",
  racingOffice: null,
  horsemen: null,
  conditionBook: null,
  stallApplication: null,
  stakes: null,
  association: null,
  phone: null,
  upcomingStakes: [],
  sources: { city: "https://www.keeneland.com/", state: "https://www.keeneland.com/", surfaces: null },
  lastVerified: "2026-12-17",
};

function card(track: typeof CHURCHILL) {
  return {
    id: track.id,
    name: track.name,
    city: track.city,
    state: track.state,
    surfaces: track.surfaces,
    photo: track.photo,
    nextRaceDays: track.nextRaceDays,
  };
}

async function install(page: import("@playwright/test").Page, hub: "on" | "off" | true | "env") {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return json({
        user: {
          id: USER,
          username: "owner",
          displayName: "Example Owner",
          role: "member",
          emailVerified: true,
          profile: { firstName: "Example" },
          preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
        },
        passSeconds: 3600,
      });
    }
    if (path === "/api/features") {
      if (hub === "on") return json({ nominationsCalendar: true, nominationsHub: true });
      if (hub === "env") return json({ nominationsCalendar: true, FEATURE_NOMINATIONS_HUB: "on" });
      if (hub === true) return json({ nominationsCalendar: true, FEATURE_NOMINATIONS_HUB: true });
      return json({ nominationsCalendar: true, nominationsHub: false });
    }
    if (path === "/api/nominations/tracks") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const tracks = [card(CHURCHILL), card(KEENELAND)].filter((track) => !q || track.name.toLowerCase().includes(q) || (track.state ?? "").toLowerCase().includes(q));
      return json({ tracks });
    }
    if (path === "/api/nominations/tracks/churchill-downs") return json({ track: CHURCHILL });
    if (path === "/api/nominations/tracks/ruidoso-downs") {
      return route.fulfill({ status: 404, json: { error: "That track was not found.", code: "not_found" } });
    }
    if (path === "/api/nominations/tracks/keeneland") return json({ track: KEENELAND });
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/nominations/reminders") return json({ prefs: { enabled: true, daysBefore: [14, 7, 1] } });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/workspaces") return json({ stables: [] });
    return json({});
  });
}

test("the track directory stays hidden unless nominationsHub is on", async ({ page }) => {
  await install(page, "off");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=tracks");
  await expect(page.getByRole("tab", { name: "Shop" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Tracks" })).toHaveCount(0);
  await page.goto("/nominations/tracks/churchill-downs");
  await expect(page).toHaveURL(/\/nominations\?/);
  await expect(page).not.toHaveURL(/\/tracks\//);
});

test("a boolean true on the env name does not turn the track directory on", async ({ page }) => {
  await install(page, true);
  await page.goto("/nominations?tab=tracks");
  await expect(page.getByRole("tab", { name: "Shop" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Tracks" })).toHaveCount(0);
});

test("FEATURE_NOMINATIONS_HUB exactly on shows the directory", async ({ page }) => {
  await install(page, "env");
  await page.goto("/nominations?tab=tracks");
  await expect(page.getByRole("tab", { name: "Tracks" })).toBeVisible();
});

test("commons originals use a thumbnail and display names drop a trailing qualifier", () => {
  expect(photoSrc("https://upload.wikimedia.org/wikipedia/commons/1/19/Churchill_Downs_-_Louisville_Kentucky.jpg?utm_source=commons")).toBe(
    "https://upload.wikimedia.org/wikipedia/commons/thumb/1/19/Churchill_Downs_-_Louisville_Kentucky.jpg/960px-Churchill_Downs_-_Louisville_Kentucky.jpg",
  );
  expect(displayTrackName("Laurel Park (race track)")).toBe("Laurel Park");
  expect(displayTrackName("Delta Downs (casino)")).toBe("Delta Downs");
  expect(dayLabel("2026-12-17")).toBe("Dec 17, 2026");
  expect(dayLabel("2026-12-16")).toBe("Dec 16, 2026");
  expect(sourceLinkLabel("https://en.wikipedia.org/wiki/Churchill_Downs")).toBe("Wikipedia");
  expect(sourceLinkLabel("https://www.raceruidoso.com/")).toBe("raceruidoso.com");
  expect(sourceLinkLabel("https://www.uqhra.com/racing-information")).toBe("uqhra.com");
});

test("an unknown track is a directory miss, not a connection error", async ({ page }) => {
  await install(page, "on");
  await page.goto("/nominations/tracks/ruidoso-downs");
  await expect(page.getByRole("heading", { name: "That track isn't in this directory" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to tracks" })).toBeVisible();
  await expect(page.getByText("Loading this track")).toHaveCount(0);
  await expect(page.getByText("Can't reach Stayblz")).toHaveCount(0);
});

test("tracks use the hub payload, hide nulls, and honour takedown", async ({ page }) => {
  await install(page, "on");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=tracks");
  await expect(page.getByRole("tab", { name: "Tracks" })).toBeVisible();
  await page.getByLabel("Search tracks").fill("zzzz");
  await expect(page.getByText("No results")).toHaveCount(0);
  await expect(page.getByText(/different spelling/i)).toBeVisible();
  await page.getByLabel("Search tracks").fill("Churchill");
  const card = page.locator(".nom-track-card", { hasText: "Churchill Downs" });
  await expect(card).toBeVisible();
  await expect(card.locator("img")).toHaveAttribute("src", /churchill-downs\.webp/);
  await expect(page.getByRole("link", { name: /Keeneland/ })).toHaveCount(0);
  await page.getByLabel("Search tracks").fill("");
  const keeneland = page.locator(".nom-track-card", { hasText: "Keeneland" });
  await expect(keeneland.locator("img")).toHaveCount(0);
  await expect(keeneland).toContainText("Keeneland");
  await card.click();
  await expect(page.getByRole("heading", { name: "Churchill Downs" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Official website" })).toHaveAttribute("href", "https://www.churchilldowns.com/");
  await expect(page.getByRole("link", { name: "Official website" })).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("link", { name: "Horsemen's office" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Bookkeeper" })).toHaveAttribute("href", /churchilldowns\.com/);
  await expect(page.getByText("Last verified Dec 17, 2026")).toBeVisible();
  await expect(page.getByRole("link", { name: "Wikipedia" })).toHaveAttribute("href", /en\.wikipedia\.org/);
  await expect(page.getByRole("link", { name: "Stall application" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Racing office" })).toHaveCount(0);
  await expect(page.getByText("Address")).toHaveCount(0);
  await page.getByRole("button", { name: /Ted Liggett/ }).click();
  const credit = page.getByRole("dialog", { name: "Photo credit" });
  await expect(credit).toContainText("CC BY-SA 4.0");
  await expect(credit.getByRole("link", { name: "source" })).toHaveAttribute("href", /commons\.wikimedia\.org/);
  await expect(page.getByRole("link", { name: "Call (502) 636-4400" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy number" })).toBeVisible();
  await expect(page.getByText("Copy number", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Upcoming race days")).toBeVisible();
  await expect(page.getByRole("link", { name: "Clark Stakes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contacts" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Racing office" })).toBeVisible();
  await expect(page.getByText("Racing secretary")).toBeVisible();
  await expect(page.getByText("Weekdays 8am–4pm")).toBeVisible();
  await expect(page.getByRole("link", { name: "Call Racing secretary +15026364410" })).toHaveAttribute("href", "tel:+15026364410");
  await expect(page.getByRole("link", { name: "Email Racing secretary" })).toHaveAttribute("href", "mailto:racing@churchilldowns.com");
  await expect(page.getByRole("link", { name: "Map 700 Central Ave, Louisville, KY 40208" })).toHaveAttribute("href", /google\.com\/maps\/search/);
  await expect(page.locator(".nom-contact-source")).toHaveAttribute("href", "https://www.churchilldowns.com/horsemen/");
  await expect(page.getByRole("heading", { name: "Stall superintendent" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Fax vet +15026364412" })).toHaveAttribute("href", "tel:+15026364412");
  await expect(page.getByRole("heading", { name: "Clockers" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Backstretch/security" })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.goto("/nominations/tracks/keeneland");
  await expect(page.getByRole("heading", { name: "Keeneland" })).toBeVisible();
  await expect(page.getByText("No contact details are listed for this track yet.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Racing office" })).toHaveCount(0);
});
