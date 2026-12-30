import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ARTIFACTS = "/opt/cursor/artifacts";

function ffId(payload: Record<string, unknown>) {
  return `ff_${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
}

const DEMARCHELIER = ffId({
  code: "gallops",
  name: "Shelbi's Star",
  breed: "Thoroughbred",
  trainer: "Steve Manley",
  sire: "Demarchelier",
  dam: "Shelbi Renee",
  starts: 15,
  wins: 2,
  places: 4,
  log: 15,
});

const YAUPON_FOAL = ffId({
  code: "gallops",
  name: "Grand Yaupon",
  breed: "Thoroughbred",
  trainer: "Steven M Asmussen",
  sire: "Yaupon",
  dam: "Media Circus",
  starts: 4,
  wins: 1,
  places: 1,
  log: 4,
});

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "rita",
  displayName: "Rita Fan",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "rita@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Rita", lastName: "Fan", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const yaupon = {
  id: "06d59064-69ba-45ca-b5a3-ed0e6749cbc8",
  name: "Yaupon",
  breed: "thoroughbred",
  sire: "Uncle Mo",
  dam: "Modification",
  damSire: "Vindication",
  fee: 10_000_000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  availability: "open",
  raceRecord: { starts: 8, wins: 6, places: 0, shows: 0, earnings: 70_326_400, currency: "USD" },
  status: "published",
};

async function mockHorse(page: Page, opts: { id: string; name: string; sire: string; dam: string; trainer: string; stallion?: "listed" | "missing" | "private" | "closed" | "fallback" }) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true, communityHorseProfile1223: "on" } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) {
      return route.fulfill({
        json: {
          id: opts.id,
          name: opts.name,
          source: "race_data",
          breed: "Thoroughbred",
          trainer: opts.trainer,
          sire: opts.sire,
          dam: opts.dam,
          sex: "Filly",
          age: "4 yrs",
          starts: 15,
          wins: 2,
          code: "gallops",
          careerStats: { starts: 15, wins: 2, earningsUsd: 66583 },
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          statsWindow: "career",
          careerStats: { starts: 15, wins: 2, earningsUsd: 66583 },
          races: [{ date: "2026-12-20", track: "Oaklawn Park", raceNumber: 8, finish: 5, fieldSize: 8, distance: "6f", surface: "dirt", raceClass: "Claiming" }],
        },
      });
    }
    if (path === "/api/public/racing-horses/share") return route.fulfill({ json: { id: opts.id, name: opts.name, sire: opts.sire, dam: opts.dam } });
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    if (path === "/api/my-racing/follows/state") return route.fulfill({ json: { state: { horse: false, family: false, person: false, relatives: 0, total: 0 } } });
    if (path === "/api/my-racing/follows") return route.fulfill({ json: { follows: [] } });
    if (path === "/api/public/stallions/by-name") {
      if (opts.stallion === "fallback") return route.fulfill({ status: 404, json: { error: "Stallion not found." } });
      if (opts.stallion === "missing") return route.fulfill({ json: { name: opts.sire, listed: false, stallion: null, matches: [] } });
      const card = {
        ...yaupon,
        fee: opts.stallion === "private" ? null : yaupon.fee,
        availability: opts.stallion === "closed" ? "closed" : "open",
        raceRecord: opts.stallion === "closed" ? {} : yaupon.raceRecord,
      };
      return route.fulfill({ json: { name: opts.sire, listed: true, stallion: card, matches: [card] } });
    }
    if (path === "/api/public/stallions") {
      return route.fulfill({
        json: {
          stallions: [{ ...yaupon, name: "Yaupon" }, { ...yaupon, id: "other", name: "Local Knowledge", sire: "Yaupon" }],
          total: 2,
          page: 0,
          more: false,
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function noOverflow(page: Page) {
  for (const width of [390, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
  }
}

test("listed sire shows pedigree, record, earnings, fee, and Stallions link", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await mockHorse(page, { id: YAUPON_FOAL, name: "Grand Yaupon", sire: "Yaupon", dam: "Media Circus", trainer: "Steven M Asmussen", stallion: "listed" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${YAUPON_FOAL}`);
  await expect(page.getByRole("heading", { name: "Details" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "About the sire" })).toBeVisible();
  const card = page.locator("#about-the-sire");
  await expect(card).toContainText("Yaupon");
  await expect(card).toContainText("Uncle Mo");
  await expect(card).toContainText("Modification");
  await expect(card).toContainText("Vindication");
  await expect(card).toContainText("8 starts · 6-0-0");
  await expect(card).toContainText("$703,264");
  await expect(card).toContainText("$100,000");
  await expect(card.getByRole("link", { name: "Open Yaupon in Stallions" })).toHaveAttribute("href", `/stallions/${yaupon.id}`);
  await noOverflow(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  await card.screenshot({ path: `${ARTIFACTS}/horse-sire-yaupon-desktop.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  await card.screenshot({ path: `${ARTIFACTS}/horse-sire-yaupon-mobile.png` });
  await page.screenshot({ path: `${ARTIFACTS}/horse-sire-yaupon-mobile-page.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await card.getByRole("link", { name: "Open Yaupon in Stallions" }).click();
  await expect(page).toHaveURL(new RegExp(`/stallions/${yaupon.id}`));
});

test("Demarchelier stays unlisted without invented stallion facts", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await mockHorse(page, { id: DEMARCHELIER, name: "Shelbi's Star", sire: "Demarchelier", dam: "Shelbi Renee", trainer: "Steve Manley", stallion: "missing" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${DEMARCHELIER}`);
  const card = page.locator("#about-the-sire");
  await expect(card).toContainText("Demarchelier");
  await expect(card).toContainText(/Sire: Demarchelier|not listed in Stayblz Stallions yet/);
  await expect(card).not.toContainText("$");
  await expect(card.getByRole("link", { name: /Stallions/ })).toHaveCount(0);
  await noOverflow(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  await card.screenshot({ path: `${ARTIFACTS}/horse-sire-demarchelier-desktop.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  await card.screenshot({ path: `${ARTIFACTS}/horse-sire-demarchelier-mobile.png` });
  await page.screenshot({ path: `${ARTIFACTS}/horse-sire-demarchelier-mobile-page.png` });
});

test("private fee and closed standing are labelled, missing record stays not on file", async ({ page }) => {
  await mockHorse(page, { id: YAUPON_FOAL, name: "Grand Yaupon", sire: "Yaupon", dam: "Media Circus", trainer: "Steven M Asmussen", stallion: "private" });
  await page.goto(`/h/${YAUPON_FOAL}`);
  await expect(page.locator("#about-the-sire")).toContainText("Private fee");

  await mockHorse(page, { id: YAUPON_FOAL, name: "Grand Yaupon", sire: "Yaupon", dam: "Media Circus", trainer: "Steven M Asmussen", stallion: "closed" });
  await page.goto(`/h/${YAUPON_FOAL}`);
  await expect(page.locator("#about-the-sire")).toContainText("Not standing this season");
  await expect(page.locator("#about-the-sire")).toContainText("Not on file");
});

test("older APIs still match the sire from directory search", async ({ page }) => {
  await mockHorse(page, { id: YAUPON_FOAL, name: "Grand Yaupon", sire: "Yaupon", dam: "Media Circus", trainer: "Steven M Asmussen", stallion: "fallback" });
  await page.goto(`/h/${YAUPON_FOAL}`);
  await expect(page.locator("#about-the-sire")).toContainText("Uncle Mo");
  await expect(page.locator("#about-the-sire").getByRole("link", { name: "Open Yaupon in Stallions" })).toBeVisible();
});
