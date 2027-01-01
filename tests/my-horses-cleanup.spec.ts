import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const FOAL = "33333333-3333-4333-8333-333333333333";

function horse(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    ownerId: ME,
    name,
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: 2024,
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
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 120000, lastRace: null },
    mine: true,
    role: "lead",
    images: [],
    records: [],
    owner: { id: ME, name: "Jason", headline: "", isFollowing: false, me: true },
    ...extra,
  };
}

async function mock(page: Page) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: { id: ME, username: "jason", displayName: "Jason", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ horsePapersCard1230: true, horseCareerSummary: true, nominationsCalendar: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/inventory/my-horses") return json({ horses: [] });
    if (path === "/api/community/me") {
      return json({
        settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
        person: { id: ME, name: "Jason", headline: "", me: true, horses: 2, starts: 0, wins: 0, earningsCents: 0, followers: 1, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
      });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      return json({ horses: [horse(HORSE, "Harbor Light"), horse(FOAL, "Pending", { status: "breeding", stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null } })], restricted: false });
    }
    if (path.endsWith("/career-summary")) return json({ careerSummary: { status: "found", starts: 4, wins: 1, seconds: 1, thirds: 0, earningsCents: 120000 } });
    if (path === "/api/horse-handoffs") {
      return json({
        handoffs: [{
          id: "handoff-1",
          status: "canceled",
          display: { key: "canceled", label: "Canceled" },
          recipientName: "Barn",
          recipientRoleLabel: "Trainer",
          horses: [{ id: HORSE, name: "Harbor Light", photoUrl: null }],
          sentAt: "2026-12-01T00:00:00.000Z",
        }],
      });
    }
    if (path === "/api/community/horse-invites") return json({ invites: [] });
    if (path.startsWith("/api/nominations")) return json({ items: [], deadlines: [] });
    if (route.request().method() === "GET") return json({});
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

for (const width of [390, 768, 1440]) {
  test(`my horses cleanup at ${width}`, async ({ page }) => {
    await mock(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/account/horses");
    await expect(page.getByRole("heading", { name: "Harbor Light" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Unnamed foal|Quiet Ribbon/ })).toBeVisible();
    await expect(page.getByPlaceholder("Search horses")).toBeVisible();
    await expect(page.getByRole("button", { name: "Upload papers for Harbor Light" })).toBeVisible();
    await expect(page.getByText("The last handoff for this horse was canceled.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Show canceled/ })).toBeVisible();
    await expect(page.getByText("Not loaded yet")).toHaveCount(0);
    await mkdir("/opt/cursor/artifacts", { recursive: true });
    await page.screenshot({ path: `/opt/cursor/artifacts/my-horses-after-${width}.png`, fullPage: true });
    const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
    expect(overflow).toBeLessThanOrEqual(1);
  });
}
