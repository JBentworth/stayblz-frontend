import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const shots = "/opt/cursor/artifacts";
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function denverPlus(days: number) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(read("year"), read("month") - 1, read("day") + days)).toISOString().slice(0, 10);
}

const upcomingDue = denverPlus(12);
const lateDue = denverPlus(18);
const pastDue = denverPlus(-40);

function race(partial: Record<string, unknown>) {
  return {
    year: 2027,
    grade: "",
    sexes: [],
    ageMin: null,
    ageMax: null,
    purseAddedCents: 5000000,
    purseEstimatedCents: null,
    formUrl: "",
    eligibility: { breed: "quarter_horse", sexes: [] },
    breed: "quarter_horse",
    ...partial,
  };
}

const races = [
  race({
    id: "champ",
    name: "Champion of Champions",
    state: "CA",
    track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
    nextDeadline: { id: "d1", kind: "sustaining", label: "Sustaining payment", dueOn: upcomingDue, amountCents: 250000 },
    deadlines: [{ id: "d1", kind: "sustaining", label: "Sustaining payment", dueOn: upcomingDue, amountCents: 250000 }],
  }),
  race({
    id: "late-futurity",
    name: "Late Pay Futurity",
    year: 2026,
    state: "AZ",
    closedLabel: "Nominations closed",
    payable: false,
    track: { id: "tp", name: "Turf Paradise", slug: "turf-paradise", state: "AZ" },
    nextDeadline: { id: "late-1", kind: "late_payment", label: "Late payment", dueOn: lateDue, amountCents: 150000 },
    deadlines: [
      { id: "nom-1", kind: "original_nomination", label: "Original nomination", dueOn: pastDue, amountCents: 25000 },
      { id: "late-1", kind: "late_payment", label: "Late payment", dueOn: lateDue, amountCents: 150000 },
    ],
  }),
  race({
    id: "ran-with-result",
    name: "Desert Classic",
    year: 2026,
    state: "AZ",
    closedLabel: "Ran Jul 2026",
    payable: false,
    raceDateEnd: "2026-07-18",
    ranOn: "2026-07-18",
    track: { id: "tp", name: "Turf Paradise", slug: "turf-paradise", state: "AZ" },
    nextDeadline: null,
    deadlines: [{ id: "old-1", kind: "entry_fee", label: "Entry fee", dueOn: "2026-06-01", amountCents: 40000 }],
    matchedResult: {
      verified: true,
      winner: "Copper Queen",
      second: "Mesa Wind",
      third: "Saguaro Dash",
      chartUrl: "https://www.example.com/desert-classic-chart",
    },
  }),
  race({
    id: "ran-no-result",
    name: "Golden State Derby",
    year: 2026,
    state: "CA",
    closedLabel: "Ran Jul 2026",
    payable: false,
    raceDateEnd: "2026-07-24",
    track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
    deadlines: [{ id: "old-2", kind: "entry_fee", label: "Entry fee", dueOn: "2026-06-10", amountCents: 50000 }],
    result: null,
  }),
  race({
    id: "heritage",
    name: "Heritage Place Futurity",
    state: "OK",
    track: { id: "rp", name: "Remington Park", slug: "remington-park", state: "OK" },
    nextDeadline: { id: "d3", kind: "sustaining", label: "Sustaining payment", dueOn: denverPlus(30), amountCents: 40000 },
    deadlines: [{ id: "d3", kind: "sustaining", label: "Sustaining payment", dueOn: denverPlus(30), amountCents: 40000 }],
  }),
];

async function install(page: Page, split: boolean) {
  const user = {
    id: USER,
    username: "owner",
    displayName: "Example Owner",
    role: "member",
    platformRole: "member",
    emailVerified: true,
    profile: { firstName: "Example", lastName: "Owner", country: "US", racingRole: "owner" },
    preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
  };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, stakesUpcomingPast: split });
    if (path === "/api/feature-flags") return json({ stakesUpcomingPast: split });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === "/api/community/me") return json({ person: { id: USER, name: "Example Owner" }, settings: {} });
    if (path === `/api/community/people/${USER}/horses`) return json({ horses: [], restricted: false });
    if (path === "/api/nominations/filters") {
      return json({
        states: [
          { state: "AZ", name: "Arizona", count: 20 },
          { state: "CA", name: "California", count: 57 },
          { state: "OK", name: "Oklahoma", count: 1 },
        ],
        tracks: [],
        unmapped: [],
        unsetBreed: 0,
      });
    }
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/nominations/races") {
      const breed = url.searchParams.get("breed") ?? "";
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const state = (url.searchParams.get("state") ?? "").toUpperCase();
      const list = races.filter((item) => {
        if (breed && item.breed !== breed) return false;
        if (state && item.state !== state) return false;
        if (q && !`${item.name}`.toLowerCase().includes(q)) return false;
        return true;
      });
      return json({ total: list.length, races: list, items: [] });
    }
    return json({});
  });
}

async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
}

async function shot(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  await page.evaluate(() => {
    const bar = document.querySelector(".gx-tabbar");
    if (bar instanceof HTMLElement) bar.style.visibility = "hidden";
  });
  await page.locator(".nom").screenshot({ path: `${shots}/${name}.png` });
  await page.evaluate(() => {
    const bar = document.querySelector(".gx-tabbar");
    if (bar instanceof HTMLElement) bar.style.visibility = "";
  });
}

async function noOverflow(page: Page, width: number) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `overflow at ${width}px`).toBeLessThanOrEqual(1);
}

test("flag off keeps the mixed stakes list and hides the Upcoming Past toggle", async ({ page }) => {
  await ready(page);
  await install(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=shop&breed=quarter_horse");
  await expect(page.getByRole("heading", { name: "Find a stake" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Upcoming or past stakes" })).toHaveCount(0);
  await expect(page.getByText("Champion of Champions").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Arizona · 20/ })).toBeVisible();
  await page.getByRole("button", { name: /Los Alamitos/ }).click();
  await expect(page.getByText("Golden State Derby").first()).toBeVisible();
});

test("Upcoming is the default, late pay stays visible, and Past shows attached results", async ({ page }) => {
  await ready(page);
  await install(page, true);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/nominations?tab=shop&breed=quarter_horse");
    await expect(page.getByRole("button", { name: "Upcoming" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Past" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Champion of Champions").first()).toBeVisible();
    await expect(page.getByText("Late Pay Futurity").first()).toBeVisible();
    await expect(page.getByText(/Late pay open/).first()).toBeVisible();
    await expect(page.getByText("Desert Classic")).toHaveCount(0);
    await expect(page.getByText("Golden State Derby")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Turf Paradise/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Arizona · 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "California · 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Oklahoma · 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Arizona · 20/ })).toHaveCount(0);
    await expect(page.getByText("3 races")).toBeVisible();
    await noOverflow(page, width);
    await shot(page, `nominations-upcoming-${width}`);

    await page.getByRole("button", { name: "Past" }).click();
    await expect(page.getByRole("button", { name: "Past" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Desert Classic").first()).toBeVisible();
    await expect(page.getByText("Champion of Champions")).toHaveCount(0);
    await expect(page.getByText("Late Pay Futurity")).toHaveCount(0);
    await expect(page.getByText("Winner")).toBeVisible();
    await expect(page.getByText("Copper Queen")).toBeVisible();
    await expect(page.getByText("Mesa Wind")).toBeVisible();
    await expect(page.getByText("Saguaro Dash")).toBeVisible();
    await expect(page.getByRole("link", { name: "Full race chart" })).toHaveAttribute("href", "https://www.example.com/desert-classic-chart");
    await page.getByRole("button", { name: /Los Alamitos/ }).click();
    await expect(page.getByText("Golden State Derby").first()).toBeVisible();
    const bare = page.locator(".nom-stake-card, .nom-feature").filter({ hasText: "Golden State Derby" });
    await expect(bare.getByText("Ran Jul 2026").first()).toBeVisible();
    await expect(bare.getByText("Results")).toHaveCount(0);
    await expect(bare.getByText("Copper Queen")).toHaveCount(0);
    await page.getByRole("button", { name: "All tracks" }).click();
    await expect(page.getByRole("button", { name: "Arizona · 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "California · 1" })).toBeVisible();
    await expect(page.getByText("2 races")).toBeVisible();
    await noOverflow(page, width);
    await shot(page, `nominations-past-${width}`);
  }
});

test("Upcoming and Past stay compatible with breed, search, and Fits my horses", async ({ page }) => {
  await ready(page);
  await install(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=shop&breed=quarter_horse");
  await page.getByRole("button", { name: "Fits my horses" }).click();
  await expect(page.getByRole("button", { name: "Fits my horses" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("searchbox").fill("Late Pay");
  await expect(page.getByText("Late Pay Futurity").first()).toBeVisible();
  await expect(page.getByText("Champion of Champions")).toHaveCount(0);
  await page.getByRole("button", { name: "Past" }).click();
  await expect(page.getByText("Late Pay Futurity")).toHaveCount(0);
  await page.getByRole("searchbox").fill("Desert");
  await expect(page.getByText("Desert Classic").first()).toBeVisible();
});
