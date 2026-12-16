import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LINKED = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CLIENT_LINK = "cccccccc-cccc-4ccc-8ccc-cccccccccccd";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Owner", lastName: "User" },
};

const own = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  horseName: "Preview Yearling",
  breed: "Thoroughbred",
  sex: "Filly",
  age: 3,
  status: "Active",
  stable: "North Barn",
  ownership: "stable",
  valueUsd: 0,
  acquiredAt: "2026-03-01",
  saddlecloth: 0,
  silksColor: "#365b43",
  coatColor: "#704a32",
  maneColor: "#2f261e",
  blaze: false,
  sire: "Justify",
  dam: "Magnolia",
  damSire: "Tapit",
  ownerHorseId: LINKED,
  photoVersion: null,
};

const client = {
  ...own,
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  horseName: "Client Mare",
  sex: "Mare",
  age: 6,
  status: "Retired",
  ownership: "client",
  clientName: "Example Owner",
  valueUsd: 25000,
  saddlecloth: 4,
  ownerHorseId: CLIENT_LINK,
};

const communityHorse = {
  id: LINKED,
  ownerId: "someone-else",
  name: "Preview Yearling",
  breed: "Thoroughbred",
  sex: "filly",
  foaledYear: 2023,
  color: "Bay",
  sire: "Justify",
  dam: "Magnolia",
  damSire: "Tapit",
  status: "racing",
  trainer: "",
  location: "",
  description: "",
  coverImageId: null,
  imageCount: 0,
  images: [],
  records: [],
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  mine: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  owner: { id: "someone-else", name: "Example Owner", headline: "Owner", isFollowing: false, me: false },
};

test("a stable horse profile leads with the barn summary", async ({ page }) => {
  test.setTimeout(90000);
  await mkdir(SHOTS, { recursive: true });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") {
      return json({
        stableInventoryCards: true,
        registryDocumentCenter: false,
        registryFilings: false,
        breedConfirmation: false,
        filingWizard: false,
        nominationsCalendar: false,
        workoutVideos: false,
        ownershipStates: false,
        catalogLookup: false,
        catalogAnyHorse: false,
      });
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/inventory") return json({ items: [own, client] });
    if (path === `/api/community/horses/${LINKED}`) return json({ horse: communityHorse });
    if (path === `/api/community/horses/${CLIENT_LINK}`) return json({ horse: { ...communityHorse, id: CLIENT_LINK, name: "Client Mare", sex: "mare" } });
    if (path.endsWith("/posts")) return json({ posts: [], next: null });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Filter · All" }).click();
  await page.getByRole("dialog", { name: "Filter horses" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("link", { name: "Open Preview Yearling's profile" }).click();
  await expect(page.getByRole("heading", { name: "Preview Yearling", level: 1 })).toBeVisible();
  const order = await page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
    const name = box(".cm-horse-identity h1");
    const summary = box(".sg-stable-summary");
    const listed = box(".cm-owner");
    const track = box(".vs-add");
    const fold = window.innerHeight - 86;
    return {
      nameBeforeSummary: !!name && !!summary && name.bottom <= summary.top + 1,
      summaryBeforeListed: !!summary && !!listed && summary.bottom <= listed.top + 1,
      listedBeforeTrack: !!listed && !!track && listed.bottom <= track.top + 1,
      nameAboveFold: !!name && name.top >= 0 && name.bottom <= fold,
      summaryAboveFold: !!summary && summary.bottom <= fold + 1,
      glass: document.querySelector(".sg-stable-summary")?.classList.contains("gx-glass") ?? false,
    };
  });
  expect(order).toEqual({
    nameBeforeSummary: true,
    summaryBeforeListed: true,
    listedBeforeTrack: true,
    nameAboveFold: true,
    summaryAboveFold: true,
    glass: true,
  });
  await expect(page.getByText("Stable-owned")).toBeVisible();
  await expect(page.getByText("Stable-owned · North Barn")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit stable record" })).toBeVisible();
  await expect(page.getByText("Hidden")).toHaveCount(0);
  await expect(page.getByText("$0")).toHaveCount(0);
  await expect(page.getByText("No races recorded")).toHaveCount(0);
  const short = await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll(".cm-horse-page button, .cm-horse-page a, .sb-back"));
    return nodes
      .filter((node) => {
        const box = node.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.height < 44;
      })
      .map((node) => `${node.tagName} ${(node.getAttribute("aria-label") || node.textContent || "").trim().slice(0, 40)} ${Math.round(node.getBoundingClientRect().height)}`);
  });
  expect(short).toEqual([]);
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBe(0);
  await page.screenshot({ path: `${SHOTS}/stable-detail-390-top.png`, animations: "disabled" });
  await page.locator("#horse-details").scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/stable-detail-390-scrolled.png`, animations: "disabled" });
  await page.evaluate(() => {
    const reset = (node: Element) => {
      if (node.scrollTop) node.scrollTop = 0;
      for (const child of node.children) reset(child);
    };
    reset(document.documentElement);
    window.scrollTo(0, 0);
  });

  await page.setViewportSize({ width: 768, height: 900 });
  await page.locator(".cm-gallery-main").scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.screenshot({ path: `${SHOTS}/stable-detail-768.png`, animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.screenshot({ path: `${SHOTS}/stable-detail-1440.png`, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inventory?filter=client");
  await page.getByRole("link", { name: "Open Client Mare's profile" }).click();
  await expect(page.getByText("Client").first()).toBeVisible();
  await expect(page.getByText("Example Owner")).toBeVisible();
  await expect(page.getByText("$25,000")).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit horse" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sale catalog" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Track in Virtual Stayblz" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/stable-detail-client-390.png`, animations: "disabled" });

  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/inventory\?filter=client/);
  await expect(page.getByRole("heading", { name: "Client Mare" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toHaveCount(0);
});
