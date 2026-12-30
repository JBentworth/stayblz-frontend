import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const ELIGIBLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const NOMINATED = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const owner = {
  id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a",
  username: "jason",
  displayName: "Jason Berry",
  role: "member",
};

function horse(id: string, name: string, sire: string, mine = true) {
  return {
    id,
    ownerId: ME,
    name,
    breed: "Quarter Horse",
    sex: "filly",
    foaledYear: 2026,
    color: "Sorrel",
    sire,
    dam: "Jess Sass Me",
    status: "racing",
    trainer: "",
    location: "Oklahoma",
    description: "",
    owned: false,
    registryDocumented: false,
    mine,
    role: mine ? "lead" : "visitor",
    visibility: "members",
    coverImageId: "",
    images: [],
    records: [],
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
    owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: mine },
  };
}

async function signIn(page: Page, profile: ReturnType<typeof horse>) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: owner, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({
        json: { catalogLookup: false, catalogAnyHorse: false, nominationsCalendar: false, workoutVideos: false },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === `/api/community/horses/${profile.id}`) return route.fulfill({ json: { horse: profile } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    return route.fulfill({ json: {} });
  });
}

test("owner horse profile nominates into the Stayblz Racing Challenge with the horse pre-selected", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  const profile = horse(ELIGIBLE, "Moonflash Jewel", "First Moonflash");
  await signIn(page, profile);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${ELIGIBLE}`);
  await expect(page.getByRole("heading", { name: "Moonflash Jewel", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("Nominated this quarter")).toHaveCount(0);
  const nominate = page.getByRole("link", { name: "Nominate to Racing Challenge" }).first();
  await expect(nominate).toBeVisible();
  await expect(nominate).toHaveAttribute("href", new RegExp(`/challenge/nominate\\?horseId=${ELIGIBLE}`));
  await nominate.scrollIntoViewIfNeeded();
  const tap = await nominate.boundingBox();
  expect(tap && tap.height >= 44).toBeTruthy();
  await page.screenshot({ path: `${ARTIFACTS}/horse_profile_nominate_cta_390.png`, animations: "disabled" });

  await page.setViewportSize({ width: 1280, height: 900 });
  await nominate.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/horse_profile_nominate_cta_1280.png`, animations: "disabled" });

  await nominate.click();
  await expect(page).toHaveURL(new RegExp(`/challenge/nominate\\?horseId=${ELIGIBLE}`));
  await expect(page.getByText("Nominating Moonflash Jewel")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Offspring details" })).toBeVisible();
  const horsePicker = page.getByRole("button", { name: /Moonflash Jewel/ });
  const sirePicker = page.locator("label", { hasText: /^Sire slot/ }).locator("select");
  await expect(horsePicker).toHaveAttribute("aria-pressed", "true");
  await expect(sirePicker).toContainText("First Moonflash");
  await expect(page.getByLabel("Dam")).toHaveValue("Jess Sass Me");
  await page.screenshot({ path: `${ARTIFACTS}/challenge_nominate_preselected_1280.png`, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_nominate_preselected_390.png`, animations: "disabled" });
});

test("already nominated horse profile shows the Challenge badge instead of a second nominate button", async ({ page }) => {
  const profile = horse(NOMINATED, "Foose Cartel", "Foose");
  await signIn(page, profile);
  await page.goto(`/community/horses/${NOMINATED}`);
  await expect(page.getByText("Nominated this quarter")).toBeVisible();
  await expect(page.getByRole("link", { name: "Nominate to Racing Challenge" })).toHaveCount(0);
  const standing = page.getByRole("link", { name: "See Challenge standing" });
  await expect(standing).toBeVisible();
  await expect(standing).toHaveAttribute("href", "/challenge");
});

test("nominate query pre-selects an eligible horse and handles unknown or nominated ids", async ({ page }) => {
  await signIn(page, horse(ELIGIBLE, "Moonflash Jewel", "First Moonflash"));
  await page.goto(`/challenge/nominate?horseId=${ELIGIBLE}&role=offspring`);
  await expect(page.getByText("Nominating Moonflash Jewel")).toBeVisible();
  await expect(page.getByRole("button", { name: /Moonflash Jewel/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("label", { hasText: /^Sire slot/ }).locator("select")).toHaveValue("11111111-1111-4111-8111-111111111111");

  await page.goto("/challenge/nominate?horseId=not-a-real-horse");
  await expect(page.getByText(/not in your current nomination list/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Offspring details" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Moonflash Jewel/ })).toHaveAttribute("aria-pressed", "false");

  await page.goto(`/challenge/nominate?horseId=${NOMINATED}`);
  await expect(page.getByRole("heading", { name: "Foose Cartel is already nominated" })).toBeVisible();
  await expect(page.getByRole("link", { name: "See Challenge standing" })).toHaveAttribute("href", "/challenge");
});
