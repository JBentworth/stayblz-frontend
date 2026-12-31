import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ME = "11111111-1111-4111-8111-111111111111";
const LINKED = "570e7e6c-1294-4844-b2bd-0ebba3988eb3";
const PLAIN = "22222222-2222-4222-8222-222222222222";
const BLANK = "33333333-3333-4333-8333-333333333333";

function horse(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    ownerId: ME,
    name,
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: 2020,
    color: "Bay",
    sire: "North Ledger",
    dam: "Quiet Ribbon",
    status: "racing",
    trainer: "",
    location: "",
    description: "",
    visibility: "members",
    coverImageId: null,
    imageCount: 0,
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    mine: true,
    role: "lead",
    images: [],
    records: [],
    owner: { id: ME, name: "Jason", headline: "", isFollowing: false, me: true },
    ...extra,
  };
}

async function mock(page: Page, options: { horseBody?: unknown; horseStatus?: number; horseFails?: number; careerStatus?: number } = {}) {
  const careerCalls: string[] = [];
  let horseCalls = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: { id: ME, username: "jason", displayName: "Jason", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") {
      return json({ horsePapersCard1230: true, horseCareerSummary: true, workoutVideos: true, nominationsCalendar: true });
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/inventory/my-horses") return json({ horses: [] });
    if (path === "/api/community/me") {
      return json({
        settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
        person: { id: ME, name: "Jason", headline: "", me: true, horses: 3, starts: 0, wins: 0, earningsCents: 0, followers: 1, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
      });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      return json({
        horses: [
          horse(LINKED, "Harbor Light", { raceData: { name: "Harbor Light", code: "gallops", runnerId: 12, linkedAt: "2026-01-01T00:00:00.000Z", syncedAt: null } }),
          horse(PLAIN, "Quiet Ribbon", { status: "retired" }),
          horse(BLANK, "No Status", { status: "" }),
          horse("not-a-community-id", "Barn Only"),
        ],
        restricted: false,
      });
    }
    if (path.endsWith("/career-summary")) {
      careerCalls.push(path);
      if (options.careerStatus === 404) return json({ error: "Horse not found.", code: "horse_not_found" }, 404);
      return json({ careerSummary: { status: "found", starts: 4, wins: 1, seconds: 1, thirds: 0, earningsCents: 120000 } });
    }
    if (path === "/api/horse-handoffs") {
      return json({
        handoffs: [
          {
            id: "handoff-live",
            status: "accepted",
            display: { key: "accepted", label: "Accepted" },
            recipientName: "Barn",
            recipientRoleLabel: "Trainer",
            horses: [{ id: LINKED, name: "Harbor Light", photoUrl: null }],
            sentAt: "2026-12-01T00:00:00.000Z",
          },
          {
            id: "handoff-c1",
            status: "canceled",
            display: { key: "canceled", label: "Canceled" },
            recipientName: "Barn",
            recipientRoleLabel: "Trainer",
            horses: [{ id: PLAIN, name: "Quiet Ribbon", photoUrl: null }],
            sentAt: "2026-11-01T00:00:00.000Z",
          },
          {
            id: "handoff-c2",
            status: "canceled",
            display: { key: "canceled", label: "Canceled" },
            recipientName: "Farm",
            recipientRoleLabel: "Breeding farm",
            horses: [{ id: BLANK, name: "No Status", photoUrl: null }],
            sentAt: "2026-10-01T00:00:00.000Z",
          },
        ],
      });
    }
    if (path === "/api/community/horse-invites") return json({ invites: [] });
    if (path.startsWith("/api/nominations")) return json({ items: [], deadlines: [], nominations: [] });
    if (path === `/api/community/horses/${LINKED}`) {
      horseCalls += 1;
      if (options.horseFails && horseCalls <= options.horseFails) {
        return json({ error: "The community is temporarily unavailable. Please try again." }, 503);
      }
      if (options.horseStatus) return json({ error: "Unavailable" }, options.horseStatus);
      return json({ horse: options.horseBody ?? horse(LINKED, "Harbor Light") });
    }
    if (path.endsWith("/posts")) return json({ posts: [], next: null });
    if (path.endsWith("/workouts")) return json({ workouts: [] });
    if (route.request().method() === "GET") return json({});
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  return careerCalls;
}

for (const width of [390, 768, 1440]) {
  test(`papers live fixes at ${width}`, async ({ page }) => {
    const careerCalls = await mock(page, { careerStatus: 404 });
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/account/horses");
    await expect(page.getByRole("heading", { name: "Harbor Light" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Show canceled (2)" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Filter by status" }).getByRole("button", { name: "Retired" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Filter by status" }).locator("button").filter({ hasText: /^$/ })).toHaveCount(0);

    const canceled = page.getByRole("button", { name: "Show canceled (2)" });
    const lastCard = page.locator(".ho-item").last();
    const cardBox = await lastCard.boundingBox();
    const buttonBox = await canceled.boundingBox();
    expect(cardBox && buttonBox && buttonBox.y >= cardBox.y + cardBox.height - 1).toBeTruthy();

    const chips = page.getByRole("group", { name: "Filter by status" });
    const chipBox = await chips.boundingBox();
    expect(chipBox && chipBox.x >= 0 && chipBox.x + chipBox.width <= width + 1).toBeTruthy();

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const edit = page.getByRole("button", { name: "Edit Harbor Light" });
    await edit.scrollIntoViewIfNeeded();
    const editBox = await edit.boundingBox();
    const fab = page.locator(".ai-orb");
    if (await fab.count()) {
      const fabBox = await fab.boundingBox();
      if (editBox && fabBox) {
        const overlap = !(editBox.x + editBox.width < fabBox.x || fabBox.x + fabBox.width < editBox.x || editBox.y + editBox.height < fabBox.y || fabBox.y + fabBox.height < editBox.y);
        expect(overlap).toBeFalsy();
      }
    }
    if (width >= 1025) {
      const privacy = page.getByRole("heading", { name: "Privacy" });
      await privacy.scrollIntoViewIfNeeded();
      const privacyBox = await page.locator(".cm-my-side").boundingBox();
      const fabBox = await fab.boundingBox();
      if (privacyBox && fabBox) {
        const overlap = !(privacyBox.x + privacyBox.width < fabBox.x || fabBox.x + fabBox.width < privacyBox.x || privacyBox.y + privacyBox.height < fabBox.y || fabBox.y + fabBox.height < privacyBox.y);
        expect(overlap).toBeFalsy();
      }
    }

    await expect.poll(() => careerCalls.filter((path) => path.includes("not-a-community-id")).length).toBe(0);
    await expect.poll(() => careerCalls.length).toBe(3);
    const firstCount = careerCalls.length;
    await page.reload();
    await expect(page.getByRole("heading", { name: "Harbor Light" })).toBeVisible();
    await page.waitForTimeout(400);
    expect(careerCalls.length).toBe(firstCount);

    const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
    expect(overflow).toBeLessThanOrEqual(1);
    await mkdir("/opt/cursor/artifacts", { recursive: true });
    await page.screenshot({ path: `/opt/cursor/artifacts/papers_fix_horses_${width}.png`, fullPage: true });

    await page.goto(`/community/horses/${LINKED}`);
    await expect(page.getByRole("heading", { name: "Harbor Light" })).toBeVisible();
    await expect(page.getByText("Something went wrong")).toHaveCount(0);
    const workouts = page.getByRole("link", { name: "All workouts" });
    if (await workouts.count()) {
      await workouts.scrollIntoViewIfNeeded();
      const linkBox = await workouts.boundingBox();
      const fabBox = await fab.boundingBox();
      if (linkBox && fabBox) {
        const overlap = !(linkBox.x + linkBox.width < fabBox.x || fabBox.x + fabBox.width < linkBox.x || linkBox.y + linkBox.height < fabBox.y || fabBox.y + fabBox.height < linkBox.y);
        expect(overlap).toBeFalsy();
      }
    }
    await page.screenshot({ path: `/opt/cursor/artifacts/papers_fix_horse_${width}.png`, fullPage: true });
  });
}

test("horse page retries a transient 503 and keeps Try again on the page", async ({ page }) => {
  await mock(page, { horseFails: 2 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${LINKED}`);
  await expect(page.getByRole("heading", { name: "Harbor Light" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Something went wrong")).toHaveCount(0);

  await mock(page, { horseStatus: 503 });
  await page.goto(`/community/horses/${LINKED}`);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.getByText("This horse isn't available")).toHaveCount(0);
});

test("horse page survives a first payload without an owner", async ({ page }) => {
  await mock(page, { horseBody: { ...horse(LINKED, "Harbor Light"), owner: undefined, records: [null], images: null } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${LINKED}`);
  await expect(page.getByRole("heading", { name: "Harbor Light" })).toBeVisible();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/papers_fix_horse_partial_390.png", fullPage: true });
});
