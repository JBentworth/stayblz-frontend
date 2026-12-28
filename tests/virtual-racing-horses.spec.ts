import { test, expect, type Page } from "@playwright/test";

// Every API is mocked: these tests prove the page flow (Public horses → race horses, one tracked list, linking, race
// data, alerts switch),
// not the real backend, FormFav or Vercel.
const ME = "11111111-1111-4111-8111-111111111111";
const OWNED = "66666666-6666-4666-8666-666666666666";
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

const row = (name: string, followers: number, extra: Record<string, unknown> = {}) => ({
  name,
  code: "gallops",
  countries: ["us"],
  starts: 3,
  wins: 1,
  places: 2,
  lastStart: { date: day(-5), track: "Parx", slug: "parx", position: 2 },
  nextEntry: { date: day(0), track: "Parx", slug: "parx", country: "us", code: "gallops", timezone: "America/New_York", raceNumber: 4, startTime: null },
  jockey: "J. Acosta",
  trainer: "Bob Smith",
  followers,
  trackingId: null,
  ...extra,
});
const meta = { building: false, updatedAt: new Date().toISOString(), coverage: { from: day(-29), to: day(2) } };
const history = [
  { date: day(0), code: "gallops", timezone: "America/New_York", track: "Parx", slug: "parx", country: "us", raceNumber: 4, raceName: "Allowance", startTime: null, status: "pending", position: null, fieldSize: 4, scratched: false, jockey: "J. Acosta", trainer: "Bob Smith" },
  { date: day(-5), code: "gallops", timezone: "America/New_York", track: "Parx", slug: "parx", country: "us", raceNumber: 2, raceName: "Maiden", startTime: null, status: "final", position: 2, fieldSize: 3, scratched: false, jockey: "K. Lee", trainer: "Bob Smith" },
];

type Row = Record<string, any>;
async function mockApp(page: Page, opts: { stables?: Row[] } = {}) {
  const calls = {
    racing: [] as string[], publicHorses: [] as string[], adds: [] as Row[], teamAdds: [] as Row[], alerts: [] as Row[], links: [] as Row[],
    ownedLinks: [] as Row[], searches: [] as string[],
  };
  // My Virtual Stayblz, and the selected team's (when opts.stables has one).
  const horses: Row[] = [];
  const teamHorses: Row[] = [];
  let n = 0;
  const id = () => `9${String(++n).padStart(7, "0")}-0000-4000-8000-000000000000`;
  const link = (name: string) => ({ name, code: "gallops", runnerId: null, linkedAt: new Date().toISOString(), syncedAt: new Date().toISOString() });
  const owned: Row = {
    id: OWNED, ownerId: ME, name: "Uno", breed: "", sex: "", foaledYear: null, color: "", sire: "", dam: "", status: "racing", trainer: "", location: "",
    description: "", visibility: "inherit", coverImageId: null, stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    mine: true, raceData: null, createdAt: "2026-11-01T12:00:00Z", updatedAt: "2026-11-01T12:00:00Z", images: [], records: [],
    owner: { id: ME, name: "Rita Racer", headline: "", isFollowing: false, me: true },
  };

  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const body = method === "GET" ? null : request.postDataJSON();
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: ME, username: "rita", displayName: "Rita Racer", role: "member" } } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: opts.stables ?? [] } });
    if (path === "/api/community/public-horses/breeds") return route.fulfill({ json: { breeds: [] } });
    if (path === "/api/community/public-horses") {
      calls.publicHorses.push(url.search);
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      return route.fulfill({
        json: {
          horses: [{ ...owned, id: "77777777-7777-4777-8777-777777777777", name: "Popular Pony", mine: false, raceData: null, owner: { id: "x", name: "Sam" }, followers: 7 }].filter((h) =>
            h.name.toLowerCase().includes(q),
          ),
          next: null,
        },
      });
    }
    if (path === `/api/community/horses/${OWNED}`) return route.fulfill({ json: { horse: owned } });
    if (path === `/api/community/horses/${OWNED}/posts`) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/community/horses/${OWNED}/formfav`) {
      calls.ownedLinks.push(body);
      Object.assign(owned, {
        breed: "Thoroughbred", sex: "colt", sire: "Into Mischief", trainer: "Bob Smith", raceData: { ...link(body.name), alertsOn: true },
        records: [{ id: "rec1", raceDate: day(-5), track: "Parx", raceName: "Maiden", distance: "8f (1,609 m)", surface: "", finish: 2, fieldSize: 3, earningsCents: 0, notes: "", fromRaceData: true }],
      });
      return route.fulfill({ json: { horse: owned } });
    }
    if (path === `/api/community/horses/${OWNED}/formfav/alerts`) {
      calls.alerts.push({ owned: true, ...body });
      return route.fulfill({ json: { alertsOn: body.on } });
    }
    if (path === "/api/stayblz-data/formfav/horses") {
      calls.searches.push(url.searchParams.get("q") ?? "");
      return route.fulfill({ json: { ...meta, records: [row("Lucky Star", 3)].filter((r) => r.name.toLowerCase().includes((url.searchParams.get("q") ?? "").toLowerCase())), nextOffset: null, total: 1 } });
    }
    if (path === "/api/stayblz-data/formfav/horse")
      return route.fulfill({ json: { ...row(url.searchParams.get("name") ?? "", 0), history } });
    if (path.startsWith("/api/stayblz-data/formfav/")) return route.fulfill({ status: 503, json: { error: "FormFav data isn't available right now." } });
    // Racing pages: one horse from the (non-North-American) Racing API feed, one from the US.
    const racing = /^\/api\/public\/racing\/horses\/(gb|us|ca)$/.exec(path);
    if (racing)
      return route.fulfill({
        json: {
          horse: { id: racing[1], name: racing[1] === "gb" ? "Galway Girl" : racing[1] === "ca" ? "Northern Dancer" : "Yankee Doodle", country: racing[1] === "gb" ? "GB" : racing[1] === "ca" ? "CAN" : "USA", foaled: 2022, sex: "filly", color: "", sire: "", dam: "", damSire: "", breeder: "", breed: "thoroughbred" },
          stats: { starts: 0, wins: 0, places: 0, shows: 0, earnings: 0 },
          starts: [],
          workouts: [],
        },
      });
    if (path === "/api/my-racing/follows/state") return route.fulfill({ json: { state: { horse: false, family: false, person: false, total: 0 } } });

    const m = /^\/api\/(my-racing|workspace)\/virtual(\/.*)?$/.exec(path);
    if (m) {
      const team = m[1] === "workspace";
      const list = team ? teamHorses : horses;
      const rest = m[2] ?? "";
      if (rest === "/state") {
        const h = list.find((x) => x.formfav?.name === url.searchParams.get("formfavName"));
        return route.fulfill({ json: { added: !!h, id: h?.id ?? null } });
      }
      if (rest === "" && method === "GET")
        return route.fulfill({
          json: {
            horses: list.map((h) => ({
              ...h,
              counts: { workouts: 0, races: h.formfav ? 1 : 0, sales: 0, notes: 0 },
              lastEntry: null,
              live: null,
              race: h.formfav ? { starts: 3, wins: 1, places: 2, lastStart: row(h.name, 0).lastStart, nextEntry: row(h.name, 0).nextEntry, trainer: "Bob Smith" } : null,
            })),
            limit: 300,
            racingLimit: 300,
          },
        });
      if (rest === "/racing-horses") {
        calls.racing.push(url.search);
        const tracked = (name: string) => list.find((h) => h.formfav?.name === name)?.id ?? null;
        const q = (url.searchParams.get("q") ?? "").toLowerCase();
        let records = [row("Lucky Star", 12), row("Other One", 4), row("Aardvark", 0)].filter((r) => r.name.toLowerCase().includes(q)).map((r) => ({ ...r, trackingId: tracked(r.name) }));
        if (url.searchParams.get("tracking") === "1") records = records.filter((r) => r.trackingId);
        return route.fulfill({ json: { ...meta, records, nextOffset: null, total: records.length } });
      }
      if (rest === "" && method === "POST") {
        if (team) calls.teamAdds.push({ body, stable: request.headers()["x-stayblz-stable"] });
        else calls.adds.push(body);
        const h = {
          id: id(), source: body.source, communityHorseId: null, racingHorseId: null, name: body.formfavName ?? body.name, breed: body.source === "formfav" ? "Thoroughbred" : "",
          sex: "", foaledYear: null, color: "", sire: body.source === "formfav" ? "Into Mischief" : body.sire ?? "", dam: "", trainer: body.source === "formfav" ? "Bob Smith" : "",
          ownerName: "", location: "", notes: "", addedBy: ME, canRemove: true, formfav: body.source === "formfav" ? link(body.formfavName) : null,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), alertsOn: true,
        };
        list.unshift(h);
        return route.fulfill({ status: 201, json: { horse: h } });
      }
      const hr = /^\/([^/]+)(\/alerts|\/formfav)?$/.exec(rest);
      const h = hr && list.find((x) => x.id === hr[1]);
      if (!h) return route.fulfill({ status: 404, json: { error: "That horse isn't in this Virtual Stayblz." } });
      if (hr![2] === "/alerts") {
        calls.alerts.push(body);
        h.alertsOn = body.on;
        return route.fulfill({ json: { alertsOn: body.on } });
      }
      if (hr![2] === "/formfav") {
        calls.links.push(body);
        Object.assign(h, { formfav: link(body.name), sire: "Into Mischief", trainer: "Bob Smith", breed: "Thoroughbred" });
        return route.fulfill({ json: { horse: h } });
      }
      const entries = h.formfav
        ? [{ id: "e1", kind: "race", entryDate: day(-5), title: "Maiden", track: "Parx", distance: "8f (1,609 m)", surface: "", timeText: "", finish: 2, fieldSize: 3, result: "", hipNumber: "", amountCents: null, notes: "", author: null, fromRaceData: true, canEdit: true, canRemove: false, createdAt: "", updatedAt: "" }]
        : [];
      const raceData = h.formfav
        ? { ...h.formfav, ...meta, available: true, followers: 12, alertsOn: h.alertsOn, horse: { ...row(h.formfav.name, 12), history } }
        : null;
      return route.fulfill({ json: { horse: h, entries, live: null, liveUnavailable: false, raceData } });
    }
    return route.fulfill({ status: 403, json: { error: "Not part of this test" } });
  });
  return { calls, horses, teamHorses };
}

// User, 2026-12-01: two tabs. Public horses = members' horses + race horses (Show: All / Members' horses / Race horses),
// and My tracked horses is one list (race horses included, no separate section).
test("Public horses: members' and race horses from one search; Show narrows it and offers that source's filters", async ({ page }) => {
  const { calls } = await mockApp(page);
  await page.goto("/my-racing?tab=virtual");
  await expect(page.getByRole("tab")).toHaveText(["My tracked horses", "Public horses"]);
  await page.getByRole("tab", { name: "Public horses" }).click();
  await expect(page).toHaveURL(/vtab=public/);
  await expect(page.getByRole("radio", { name: "All" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("heading", { name: "Members' horses" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Race horses/ })).toBeVisible();
  await expect(page.locator(".vs-prow[data-horse]")).toHaveCount(1);
  const cards = page.locator(".vs-rcard");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText("Lucky Star");
  await expect(cards.nth(0)).toContainText("12 following");
  await expect(cards.nth(1)).toContainText("4 following");
  await expect(page.getByText("FormFav", { exact: true })).toHaveCount(0); // nothing is named after the data source
  // All: one search box, no source filters.
  await expect(page.getByLabel("Tracking only")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Breed" })).toHaveCount(0);

  await page.getByPlaceholder("Search horses by name").fill("lucky");
  await expect(cards).toHaveCount(1);
  await expect(page.getByText("No members' horses match “lucky”")).toBeVisible();
  expect(calls.racing.at(-1)).toContain("q=lucky");
  expect(calls.publicHorses.at(-1)).toContain("q=lucky");

  // Track asks which list; with no team, only My Virtual Stayblz (user, 2026-12-01).
  await cards.nth(0).getByRole("button", { name: "Track in Virtual Stayblz" }).click();
  const choice = cards.nth(0).getByRole("group", { name: "Track Lucky Star in Virtual Stayblz" });
  await expect(choice).toContainText("Join or create a stable to share horses with your team.");
  await choice.getByRole("button", { name: "Add" }).click();
  await expect(cards.nth(0).getByText("Tracking", { exact: true })).toBeVisible();
  expect(calls.adds[0]).toEqual({ source: "formfav", formfavName: "Lucky Star", formfavCode: "gallops" });

  // Race horses only: its own filters; the search stays.
  await page.getByRole("radio", { name: "Race horses" }).click();
  await expect(page).toHaveURL(/vshow=race/);
  await expect(page.locator(".vs-prow[data-horse]")).toHaveCount(0);
  await page.getByPlaceholder("Search horses by name").fill("");
  await expect(cards).toHaveCount(3);
  await page.getByLabel("Tracking only").check();
  await expect(cards).toHaveCount(1);
  expect(calls.racing.at(-1)).toContain("tracking=1");

  // Members' horses only (horses from members' inventories): no race data asked for.
  const before = calls.racing.length;
  await page.getByRole("radio", { name: "Members' horses" }).click();
  await expect(page).toHaveURL(/vshow=members/);
  await expect(page.locator(".vs-prow[data-horse]")).toHaveCount(1);
  await expect(cards).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Breed" })).toBeVisible();
  expect(calls.racing.length).toBe(before);

  // Back to All: a filter chosen under Race horses no longer narrows the list.
  await page.getByRole("radio", { name: "All" }).click();
  await expect(cards).toHaveCount(3);
  await expect(page.getByLabel("Tracking only")).toHaveCount(0);

  // My tracked horses: one list, the race horse with the others, no sections.
  await page.getByRole("tab", { name: "My tracked horses" }).click();
  await expect(page).not.toHaveURL(/vshow=/);
  await expect(page.getByRole("region", { name: "Racing horses you track" })).toHaveCount(0);
  await expect(page.locator(".vs-list-head")).toHaveCount(0);
  const card = page.locator(".vs-cards > li").filter({ hasText: "Lucky Star" });
  await expect(card).toContainText("Last 30 days: 3 starts · 1 win · 2 top 3");
  await expect(card).toContainText("Entered: Parx R4");
  await card.getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("heading", { name: "Lucky Star" })).toBeVisible();
  await page.getByRole("button", { name: "← All tracked horses" }).click();
  await expect(card).toBeVisible();
});

// User, 2026-12-01: every Track asks which list: My Virtual Stayblz, or the team selected in Stable workspace.
test("Track asks which list: My Virtual Stayblz or the selected team, from the list and from the horse's stats", async ({ page }) => {
  const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const { calls } = await mockApp(page, { stables: [{ id: STABLE, name: "Sunrise Barn", role: "member" }] });
  await page.goto("/my-racing?tab=virtual&vtab=public&vshow=race");
  const first = page.locator(".vs-rcard").first();
  await expect(first).toContainText("Lucky Star");
  await first.getByRole("button", { name: "Track in Virtual Stayblz" }).click();
  const choice = first.getByRole("group", { name: "Track Lucky Star in Virtual Stayblz" });
  const mine = choice.locator(".vs-add-row", { hasText: "My Virtual Stayblz" });
  const team = choice.locator(".vs-add-row", { hasText: "Team · Sunrise Barn" });
  await expect(mine.getByRole("button", { name: "Add" })).toBeVisible();
  await expect(team.getByRole("button", { name: "Add" })).toBeVisible();

  // Team only: sent to the team's list with the stable. This is the personal page, so the row doesn't say Tracking.
  await team.getByRole("button", { name: "Add" }).click();
  await expect(team).toContainText("Added ✓");
  await expect(team.getByRole("link", { name: "Open" })).toHaveAttribute("href", /^\/workspace\/virtual\?horse=/);
  expect(calls.teamAdds).toEqual([{ body: { source: "formfav", formfavName: "Lucky Star", formfavCode: "gallops" }, stable: STABLE }]);
  expect(calls.adds).toEqual([]);
  await expect(first.getByText("Tracking", { exact: true })).toHaveCount(0);
  await expect(first.getByRole("button", { name: "Open" })).toHaveCount(0);

  // The horse's stats (its name opens them): the same choice, and the team already has it.
  await page.locator(".vs-rcard").nth(1).getByRole("button", { name: "Other One" }).click();
  const stats = page.getByRole("dialog", { name: "Other One" });
  await expect(stats.getByText(/Last 30 days in the US/)).toBeVisible();
  await stats.getByRole("button", { name: "Track in Virtual Stayblz" }).click();
  const statsChoice = stats.getByRole("group", { name: "Track Other One in Virtual Stayblz" });
  await expect(statsChoice).toContainText("Team · Sunrise Barn");
  await statsChoice.locator(".vs-add-row", { hasText: "My Virtual Stayblz" }).getByRole("button", { name: "Add" }).click();
  await expect(statsChoice.locator(".vs-add-row", { hasText: "My Virtual Stayblz" })).toContainText("Added ✓");
  expect(calls.adds).toEqual([{ source: "formfav", formfavName: "Other One", formfavCode: "gallops" }]);
  await stats.getByRole("button", { name: /close/i }).first().click();
  // Added to this page's own list: its row now says Tracking and opens the tracked horse.
  const second = page.locator(".vs-rcard").nth(1);
  await expect(second.getByText("Tracking", { exact: true })).toBeVisible();
  await expect(second.getByRole("button", { name: "Open" })).toBeVisible();

  // Phones: the open choice fits the card.
  await page.setViewportSize({ width: 360, height: 780 });
  await first.getByRole("button", { name: "Track in Virtual Stayblz" }).click();
  await first.getByRole("button", { name: "Track in Virtual Stayblz" }).click();
  await expect(choice).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("one tracked list mixes horses typed in by hand and race horses, newest first", async ({ page }) => {
  const { horses } = await mockApp(page);
  const base = { communityHorseId: null, racingHorseId: null, breed: "", sex: "", foaledYear: null, color: "", sire: "", dam: "", trainer: "", ownerName: "", location: "", notes: "", addedBy: ME, canRemove: true, alertsOn: true, createdAt: "", updatedAt: "" };
  horses.push(
    { ...base, id: "80000000-0000-4000-8000-000000000003", source: "formfav", name: "Lucky Star", formfav: { name: "Lucky Star", code: "gallops", runnerId: null, linkedAt: "", syncedAt: "" } },
    { ...base, id: "80000000-0000-4000-8000-000000000002", source: "manual", name: "Hand Typed", formfav: null },
    { ...base, id: "80000000-0000-4000-8000-000000000001", source: "formfav", name: "Other One", formfav: { name: "Other One", code: "harness", runnerId: null, linkedAt: "", syncedAt: "" } },
  );
  await page.goto("/my-racing?tab=virtual");
  const cards = page.locator(".vs-cards > li");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText("Lucky Star");
  await expect(cards.nth(1)).toContainText("Hand Typed");
  await expect(cards.nth(1)).toContainText("Nothing logged yet");
  await expect(cards.nth(2)).toContainText("Harness");
  await expect(page.getByText("Your horses", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Only racing horses so far/)).toHaveCount(0);
  await page.getByPlaceholder("Filter by name").fill("a");
  await expect(cards).toHaveCount(2);
});

test("old Racing horses links still land: on Race horses, or on the tracked horse", async ({ page }) => {
  const { horses } = await mockApp(page);
  horses.push({
    id: "80000000-0000-4000-8000-000000000009", source: "formfav", communityHorseId: null, racingHorseId: null, name: "Lucky Star", breed: "", sex: "", foaledYear: null, color: "", sire: "",
    dam: "", trainer: "", ownerName: "", location: "", notes: "", addedBy: ME, canRemove: true, alertsOn: true, createdAt: "", updatedAt: "",
    formfav: { name: "Lucky Star", code: "gallops", runnerId: null, linkedAt: "", syncedAt: "" },
  });
  await page.goto("/my-racing?tab=virtual&vtab=racing");
  await expect(page).toHaveURL(/vtab=public&vshow=race/);
  await expect(page.getByRole("radio", { name: "Race horses" })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".vs-rcard")).toHaveCount(3);

  await page.goto("/my-racing?tab=virtual&horse=80000000-0000-4000-8000-000000000009&vtab=racing");
  await expect(page.getByRole("heading", { name: "Lucky Star" })).toBeVisible();
  await expect(page).not.toHaveURL(/vtab=/);
  await page.getByRole("button", { name: "← All tracked horses" }).click();
  await expect(page.getByRole("tab", { name: "My tracked horses" })).toHaveAttribute("aria-selected", "true");
});

test("a tracked racing horse: race data, followers, own alerts switch, race-data log rows can't be removed", async ({ page }) => {
  const { calls } = await mockApp(page);
  await page.goto("/my-racing?tab=virtual&vtab=public&vshow=race");
  const first = page.locator(".vs-rcard").first();
  await first.getByRole("button", { name: "Track in Virtual Stayblz" }).click();
  await first.getByRole("button", { name: "Add" }).click();
  await first.getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("heading", { name: "Lucky Star" })).toBeVisible();
  await expect(page.getByRole("button", { name: "← All tracked horses" })).toBeVisible();
  const panel = page.getByRole("region", { name: "Race data" });
  await expect(panel.getByText("12 following on Stayblz")).toBeVisible();
  await expect(panel.getByText("Parx R4", { exact: false })).toBeVisible();
  const alerts = panel.getByLabel(/Alert me when Lucky Star is entered/);
  await expect(alerts).toBeChecked();
  await alerts.click(); // flips once the server has saved it
  await expect(page.getByText("Race alerts off for you.")).toBeVisible();
  await expect(alerts).not.toBeChecked();
  expect(calls.alerts.at(-1)).toEqual({ on: false });

  await page.getByRole("button", { name: /^Races/ }).click();
  const log = page.locator(".vs-entry").filter({ hasText: "Maiden" });
  await expect(log.getByText("Race data")).toBeVisible();
  await expect(log.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  await expect(log.getByRole("button", { name: /^Edit/ })).toBeVisible();

  await page.getByRole("button", { name: "← All tracked horses" }).click();
  await expect(page.locator(".vs-cards > li").filter({ hasText: "Lucky Star" })).toBeVisible();
});

test("a horse typed in by hand links to a racing horse; linked details are locked in the editor", async ({ page }) => {
  const { calls, horses } = await mockApp(page);
  horses.push({
    id: "80000000-0000-4000-8000-000000000001", source: "manual", communityHorseId: null, racingHorseId: null, name: "My Star", breed: "", sex: "", foaledYear: null,
    color: "", sire: "Guess", dam: "", trainer: "", ownerName: "", location: "", notes: "", addedBy: ME, canRemove: true, formfav: null, alertsOn: true,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
  await page.goto("/my-racing?tab=virtual&horse=80000000-0000-4000-8000-000000000001");
  await page.getByRole("button", { name: "Link to a racing horse" }).click();
  const dialog = page.getByRole("dialog", { name: "Link My Star to a racing horse" });
  await dialog.getByLabel("Racing horse's name").fill("lucky");
  await dialog.getByRole("button", { name: "Link to Lucky Star" }).click();
  await expect(dialog).toBeHidden();
  expect(calls.links[0]).toEqual({ name: "Lucky Star", code: "gallops" });
  expect(calls.searches).toContain("lucky");
  await expect(page.getByText("Linked: Lucky Star")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unlink race data" })).toBeVisible();

  await page.getByRole("button", { name: "Edit details" }).click();
  const edit = page.getByRole("dialog", { name: "Edit My Star" });
  await expect(edit.getByText(/come from race data while the horse is linked/)).toBeVisible();
  await expect(edit.getByLabel("Sire")).toBeDisabled();
  await expect(edit.getByLabel("Trainer")).toBeDisabled();
  await expect(edit.getByLabel("Colour")).toBeEnabled();
});

test("owned horse profile: link to race data, race-data records tagged, owner's alerts switch; Public horses show followers", async ({ page }) => {
  const { calls } = await mockApp(page);
  await page.goto(`/community/horses/${OWNED}`);
  const card = page.getByRole("region", { name: "Race data" });
  await card.getByRole("button", { name: "Link to a racing horse" }).click();
  const dialog = page.getByRole("dialog", { name: "Link Uno to a racing horse" });
  await dialog.getByLabel("Racing horse's name").fill("Lucky Star");
  await dialog.getByRole("button", { name: "Link to Lucky Star" }).click();
  await expect(dialog).toBeHidden();
  expect(calls.ownedLinks[0]).toEqual({ name: "Lucky Star", code: "gallops" });
  await expect(card.locator("p", { hasText: /^Linked to Lucky Star · Thoroughbreds$/ })).toBeVisible();
  await expect(page.locator("table").getByText("Race data")).toBeVisible();
  await card.getByLabel(/Alert me when it's entered/).click();
  await expect(card.getByText("Race alerts off.")).toBeVisible();
  await expect(card.getByLabel(/Alert me when it's entered/)).not.toBeChecked();
  expect(calls.alerts.at(-1)).toEqual({ owned: true, on: false });

  await page.goto("/my-racing?tab=virtual&vtab=public");
  await expect(page.getByText("7 following")).toBeVisible();
});

test("Public horses fits a 360 px phone without sideways scrolling, in each Show choice", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const show of ["", "&vshow=race", "&vshow=members"]) {
    await page.goto(`/my-racing?tab=virtual&vtab=public${show}`);
    await expect(page.locator(show === "&vshow=members" ? ".vs-prow[data-horse]" : ".vs-rcard").first()).toBeVisible();
    if (!show) await page.screenshot({ path: "test-results/virtual-public-all-360.png", fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, show || "all").toBeLessThanOrEqual(0);
  }
});

test("+ Add horse: racing horses come from US race data only and open in the tracked list", async ({ page }) => {
  const { calls } = await mockApp(page);
  await page.goto("/my-racing?tab=virtual");
  await page.getByRole("button", { name: "+ Add horse" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse to Virtual Stayblz" });
  await expect(dialog.getByRole("tab", { name: "Racing data" })).toHaveCount(0);
  await dialog.getByRole("tab", { name: "US racing" }).click();
  await dialog.getByLabel(/Search US race cards/).fill("lucky");
  await expect(dialog.getByText("Gallops · United States · Trainer Bob Smith")).toBeVisible();
  expect(calls.searches.at(-1)).toBe("lucky");
  await dialog.getByRole("button", { name: "Add Lucky Star" }).click();
  await expect(dialog).toBeHidden();
  expect(calls.adds[0]).toEqual({ source: "formfav", formfavName: "Lucky Star", formfavCode: "gallops" });
  await expect(page).not.toHaveURL(/vtab=/);
  await expect(page.getByRole("button", { name: "← All tracked horses" })).toBeVisible();
});

test("racing horse pages offer tracking only for US horses", async ({ page }) => {
  await mockApp(page);
  await page.goto("/racing/horses/gb");
  await expect(page.getByRole("heading", { name: /Galway Girl/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Track in Virtual Stayblz" })).toHaveCount(0);
  await page.goto("/racing/horses/ca");
  await expect(page.getByRole("heading", { name: /Northern Dancer/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Track in Virtual Stayblz" })).toHaveCount(0);
  await page.goto("/racing/horses/us");
  await expect(page.getByRole("heading", { name: /Yankee Doodle/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Track in Virtual Stayblz" })).toBeVisible();
});
