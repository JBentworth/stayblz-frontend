import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";

const PREVIEW_ID = "fee2bc5f-3d44-4e28-a92f-635c3e97876a";
const HINT = "Only visible to you — not live yet";
const HORSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const previewUser = {
  id: PREVIEW_ID,
  username: "jason",
  displayName: "Jason Berry",
  role: "member",
};

const otherUser = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

function horse(mine: boolean) {
  return {
    id: HORSE,
    ownerId: PREVIEW_ID,
    name: "Moonflash Jewel",
    breed: "Quarter Horse",
    sex: "filly",
    foaledYear: 2026,
    color: "Sorrel",
    sire: "First Moonflash",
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
    owner: { id: PREVIEW_ID, name: "Jason Berry", headline: "Owner", isFollowing: false, me: mine },
  };
}

async function signIn(page: Page, user: typeof previewUser | typeof otherUser) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: horse(user.id === PREVIEW_ID) } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    return route.fulfill({ json: {} });
  });
}

test("preview account sees Racing Challenge with a private mark", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, previewUser);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible({ timeout: 60_000 });
  const nav = page.getByRole("navigation", { name: "Main" });
  const link = nav.getByRole("link", { name: /Racing Challenge/ });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("title", HINT);
  await expect(link.locator(".gx-challenge-private")).toHaveAttribute("title", HINT);

  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".sq-private-badge")).toHaveText("Private");
  await expect(page.locator(".sq-private-badge")).toHaveAttribute("title", HINT);
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_preview_allowed_1280.png`, animations: "disabled" });

  await page.goto("/challenge/nominate");
  await expect(page.getByRole("heading", { name: "Nominate a horse" })).toBeVisible({ timeout: 30_000 });
  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible({ timeout: 30_000 });
});

test("other signed-in accounts cannot see Racing Challenge", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, otherUser);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Racing Challenge/ })).toHaveCount(0);

  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toHaveCount(0);
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_preview_blocked_1280.png`, animations: "disabled" });

  await page.goto("/challenge/nominate");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible({ timeout: 30_000 });
  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible({ timeout: 30_000 });
  await page.goto("/challenge/unknown");
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible({ timeout: 30_000 });

  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Moonflash Jewel" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("region", { name: "Stayblz Racing Challenge" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Racing Challenge" })).toHaveCount(0);
});

test("preview account still sees the horse-profile Challenge card", async ({ page }) => {
  await signIn(page, previewUser);
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("link", { name: "Nominate to Racing Challenge" }).first()).toBeVisible();
});
