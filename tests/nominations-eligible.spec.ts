import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const shots = ["/opt/cursor/artifacts", "/cursor/stores/self/nominations-search"];
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MARE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01";

function mare() {
  return {
    id: MARE,
    ownerId: USER,
    name: "Example Mare",
    breed: "Quarter Horse",
    sex: "mare",
    foaledYear: 2022,
    color: "Bay",
    sire: "Example Sire",
    dam: "Example Dam",
    status: "training",
    trainer: "Demo Trainer",
    location: "Sample Farm",
    foalingState: "OK",
    description: "",
    visibility: "members",
    coverImageId: null,
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    mine: true,
    role: "lead",
    careAccess: "lead",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    images: [],
    records: [],
    owner: { id: USER, name: "Example Owner", headline: "", isFollowing: false, me: true },
    owners: [],
  };
}

async function install(page: Page, suggestions: unknown) {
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
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/updates")) return json({ updates: [] });
    if (path === `/api/community/horses/${MARE}`) return json({ horse: mare() });
    if (path === `/api/community/horses/${MARE}/posts`) return json({ posts: [], next: null });
    if (path === `/api/nominations/horses/${MARE}/suggestions`) return json(suggestions);
    if (path === `/api/nominations/horses/${MARE}/nominations`) return json({ canEdit: true, nominations: [] });
    if (path === `/api/nominations/horses/${MARE}/schedule`) return json({ items: [] });
    return json({});
  });
}

async function shot(page: Page, name: string) {
  for (const dir of shots) mkdirSync(dir, { recursive: true });
  await page.locator("#suggested-races").evaluate((el) => {
    const bar = document.querySelector("header");
    const top = bar instanceof HTMLElement ? bar.getBoundingClientRect().height + 8 : 64;
    const y = el.getBoundingClientRect().top + window.scrollY - top;
    window.scrollTo(0, Math.max(0, y));
  });
  for (const dir of shots) await page.screenshot({ path: `${dir}/${name}.png` });
}

test("a 4-year-old mare sees only races she can run", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await install(page, {
    eligible: [
      {
        raceId: "maturity",
        raceName: "Vessels Maturity",
        trackName: "Los Alamitos",
        year: 2026,
        summary: "4-year-olds",
        reasons: ["Breed is Quarter Horse"],
      },
      {
        raceId: "mildred",
        raceName: "Mildred N. Vessels Memorial",
        trackName: "Los Alamitos",
        year: 2026,
        summary: "3 & up · Fillies & Mares",
        reasons: ["Breed is Quarter Horse"],
      },
      {
        raceId: "champ",
        raceName: "Champion of Champions",
        trackName: "Los Alamitos",
        year: 2026,
        summary: "3 & up",
        reasons: ["Breed is Quarter Horse"],
      },
    ],
    unclear: [],
    gaps: [],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${MARE}`);
  const section = page.locator("#suggested-races");
  await expect(section.getByRole("heading", { name: "Eligible" })).toBeVisible();
  await expect(section.getByText("Vessels Maturity")).toBeVisible();
  await expect(section.getByText("4-year-olds")).toBeVisible();
  await expect(section.getByText("3 & up · Fillies & Mares")).toBeVisible();
  await expect(section.getByText("Breed is Quarter Horse")).toHaveCount(0);
  await expect(section.getByText(/Futurity|Derby|Oaks|Ed Burke/)).toHaveCount(0);
  await expect(section.getByText("No results")).toHaveCount(0);
  const paint = await section.getByRole("button", { name: "Point to this race" }).first().evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(paint).toContain("linear-gradient");
  const height = await section.getByRole("button", { name: "Point to this race" }).first().evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBeGreaterThanOrEqual(44);
  await shot(page, "nominations-eligible-mare-390");
  await page.setViewportSize({ width: 768, height: 1024 });
  await shot(page, "nominations-eligible-mare-768");
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "nominations-eligible-mare-1440");
});

test("a horse missing a foaling year gets one prompt instead of a race list", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await install(page, {
    eligible: [{ raceId: "fut", raceName: "Los Alamitos Futurity", trackName: "Los Alamitos", year: 2026, summary: "2-year-olds · Colts", reasons: [] }],
    unclear: [],
    gaps: [{ horseId: MARE, field: "foaledYear", label: "Add foaling year" }],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${MARE}`);
  const section = page.locator("#suggested-races");
  await expect(section.getByText("Los Alamitos Futurity")).toHaveCount(0);
  await expect(section.getByRole("link", { name: "Add foaling year" })).toBeVisible();
  await expect(section.getByText("No results")).toHaveCount(0);
  await expect(section.getByRole("heading", { name: "Eligible" })).toHaveCount(0);
});
