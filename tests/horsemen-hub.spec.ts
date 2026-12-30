import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const shots = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Ada Owner",
  role: "member",
  email: "ada@example.test",
  emailVerified: true,
  profile: { firstName: "Ada", lastName: "Owner", country: "US", racingRole: "trainer", communityRoles: ["trainer"], organisation: "", city: "Cheyenne", bio: "" },
};
const groupId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const chatId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const associationId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const group = {
  id: groupId,
  name: "Mountain West HBPA",
  description: "Condition book notes for the mountain circuit.",
  visibility: "public",
  region: "Mountain West",
  track: "Wyoming Downs",
  discipline: "Thoroughbred",
  interest: "HBPA",
  memberCount: 32,
  lastActivityAt: "2026-12-30T12:00:00.000Z",
  conversationId: chatId,
  membership: { role: "owner", status: "active" },
};

async function mock(page: Page, hubOn: boolean) {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { horsemenHub: hubOn, horsemenVideo: hubOn, reproduction: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0 } });
    if (path === "/api/horsemen/hub") {
      return route.fulfill({
        json: {
          mine: [group],
          discover: [{ ...group, id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Kentucky breeders", region: "Kentucky", interest: "Breeders", membership: null, memberCount: 18 }],
          activity: [{ groupId, groupName: group.name, authorName: "Rita Rider", text: "Who is pointing maidens at the August meet?", at: "2026-12-30T12:00:00.000Z" }],
          people: [{ id: "22222222-2222-4222-8222-222222222222", name: "Rita Rider", role: "jockey", city: "Laramie" }],
          supply: [{ region: "Mountain West", horses: 4, raceReady: 2 }],
          listings: [],
          regions: ["Mountain West", "Kentucky"],
          disciplines: ["Thoroughbred", "Quarter Horse"],
          interests: ["HBPA", "Breeders"],
        },
      });
    }
    if (path === "/api/horsemen/inventory" && method === "GET") {
      return route.fulfill({ json: { horses: [{ id: "h1", name: "Night Watch", breed: "Thoroughbred", listing: null }], regions: ["Mountain West"], conditions: ["Maiden"], readiness: ["race_ready"] } });
    }
    if (path === "/api/horsemen/inventory/browse") {
      return route.fulfill({
        json: {
          horses: [
            { id: "h1", name: "Night Watch", breed: "Thoroughbred", sex: "gelding", sexBand: "Colt/Gelding", foaledYear: 2023, ageBand: "3YO", stateBred: "WY", trainer: "Ada Owner", ownerId: member.id, ownerName: "Ada Owner", region: "Mountain West", track: "Wyoming Downs", condition: "Maiden", readiness: "race_ready", surface: "dirt", distance: "sprint", claimingPrice: "", mine: true },
            { id: "h2", name: "Bluegrass Star", breed: "Thoroughbred", sex: "filly", sexBand: "Filly/Mare", foaledYear: 2024, ageBand: "2YO", stateBred: "KY", trainer: "Boone Farm", ownerId: "33333333-3333-4333-8333-333333333333", ownerName: "Boone Farm", region: "Kentucky", track: "Keeneland", condition: "Allowance", readiness: "thirty_days", surface: "turf", distance: "route", claimingPrice: "5000", mine: false },
          ],
          regions: ["Mountain West", "Kentucky"],
          conditions: ["Maiden", "Allowance"],
          readiness: ["race_ready", "thirty_days"],
          ages: ["2YO", "3YO", "4YO+"],
          sexes: ["Colt/Gelding", "Filly/Mare"],
        },
      });
    }
    if (path === `/api/horsemen/groups/${associationId}`) {
      return route.fulfill({
        json: {
          group: {
            ...group,
            id: associationId,
            name: "WABRA",
            description: "Washington breeders.",
            kind: "association",
            verified: true,
            about: "Official association for Washington breeders.",
            contactEmail: "office@example.test",
            website: "https://example.test",
            duesAmountCents: 7500,
            duesInterval: "annual",
            callCode: "abcd-efgh",
            membership: { role: "owner", status: "active" },
          },
          posts: [],
          announcements: [{ id: "a1", body: "Annual meeting is in March.", createdAt: "2026-12-30T12:00:00.000Z", authorName: "Ada Owner", pinned: true }],
          events: [],
          polls: [],
          members: [{ id: member.id, name: "Ada Owner", role: "owner", city: "Cheyenne" }],
          requests: [],
          videoOn: true,
          dues: {
            amountCents: 7500,
            interval: "annual",
            period: "2026",
            dueOn: "2026-01-31",
            paid: false,
            status: "overdue",
            paidCount: 1,
            memberCount: 2,
            outstandingCents: 7500,
            onlinePay: false,
            onlinePayNote: "Dues are recorded when an admin marks them paid. Online pay links are not set up for associations yet.",
            members: [
              { id: member.id, name: "Ada Owner", paid: false, status: "overdue", amountCents: 7500 },
              { id: "22222222-2222-4222-8222-222222222222", name: "Rita Rider", paid: true, paidAt: "2026-12-12T18:00:00.000Z", status: "paid", amountCents: 7500 },
            ],
          },
        },
      });
    }
    if (path === `/api/horsemen/groups/${groupId}`) {
      return route.fulfill({
        json: {
          group: { ...group, callCode: "abcd-efgh" },
          posts: [{ id: "p1", body: "Who is pointing maidens at the August meet?", createdAt: "2026-12-30T12:00:00.000Z", authorId: member.id, authorName: "Ada Owner" }],
          announcements: [],
          videoOn: true,
          events: [{ id: "e1", title: "Condition book meeting", startsAt: "2027-01-12T18:00:00.000Z", location: "Track kitchen", notes: "" }],
          polls: [{ id: "o1", question: "Move the meeting to Thursday?", closed: false, myOptionId: null, options: [{ id: "opt1", label: "Thursday", votes: 3 }, { id: "opt2", label: "Friday", votes: 1 }] }],
          members: [{ id: member.id, name: "Ada Owner", role: "owner", city: "Cheyenne" }, { id: "22222222-2222-4222-8222-222222222222", name: "Rita Rider", role: "member", city: "Laramie" }],
          requests: [],
        },
      });
    }
    return route.fulfill({ json: {} });
  });
}

test("the hub stays hidden while the flag is off", async ({ page }) => {
  await mock(page, false);
  await page.goto("/horsemen");
  await expect(page.getByRole("heading", { name: /Horsemen/ })).toHaveCount(0);
});

test("horsemen can browse horses, open a group, and reach chat", async ({ page }) => {
  test.setTimeout(90_000);
  await mock(page, true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/horsemen");
  await expect(page.getByRole("heading", { name: "Horsemen's Hub." })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: /Browse horses/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /My groups/ })).toBeVisible();
  await page.getByRole("link", { name: /Browse horses/ }).click();
  await expect(page.getByRole("heading", { name: "Browse horses." })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Night Watch")).toBeVisible();
  await expect(page.getByRole("link", { name: "Contact" })).toBeVisible();
  await page.getByLabel("Region").selectOption("Kentucky");
  await expect(page.getByText("Bluegrass Star")).toBeVisible();
  await expect(page.getByText("Night Watch")).toHaveCount(0);
  await page.getByRole("button", { name: "More filters" }).click();
  await expect(page.getByLabel("Condition")).toBeVisible();
  await page.goto("/horsemen/groups");
  await expect(page.getByRole("heading", { name: "My groups." })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Create group" })).toBeVisible();
  await page.getByRole("link", { name: "Open", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mountain West HBPA." })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Open chat" })).toHaveAttribute("href", `/messages/${chatId}`);
  await expect(page.getByRole("link", { name: "Join call" })).toHaveAttribute("href", "/paddock/abcd-efgh");
  await expect(page.getByText("Who is pointing maidens at the August meet?")).toBeVisible();
  await page.getByRole("radio", { name: "Members" }).click();
  await expect(page.getByText("Rita Rider")).toBeVisible();
  await page.getByRole("radio", { name: "Meetings" }).click();
  await expect(page.getByText("Condition book meeting")).toBeVisible();
  await expect(page.getByText("2027-01-12T18:00:00.000Z")).toHaveCount(0);
  await expect(page.getByText("Move the meeting to Thursday?")).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [390, 1280] as const) {
    test(`hub looks right in ${theme} at ${width}px`, async ({ page }) => {
      test.setTimeout(90_000);
      mkdirSync(shots, { recursive: true });
      await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
      await mock(page, true);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
      await page.goto("/horsemen");
      await expect(page.getByRole("heading", { name: "Horsemen's Hub." })).toBeVisible({ timeout: 20_000 });
      await page.screenshot({ path: `${shots}/horsemen-hub-${theme}-${width}-v2.png` });
      await page.goto("/horsemen/horses");
      await expect(page.getByRole("heading", { name: "Browse horses." })).toBeVisible({ timeout: 20_000 });
      if (width === 390) await page.getByText("Night Watch").evaluate((node) => node.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: `${shots}/horsemen-horses-${theme}-${width}-v2.png` });
      await page.goto("/horsemen/groups");
      await expect(page.getByRole("heading", { name: "My groups." })).toBeVisible({ timeout: 20_000 });
      await page.screenshot({ path: `${shots}/horsemen-groups-${theme}-${width}-v2.png` });
      await page.goto(`/horsemen/groups/${groupId}`);
      await expect(page.getByRole("heading", { name: "Mountain West HBPA." })).toBeVisible({ timeout: 20_000 });
      await page.screenshot({ path: `${shots}/horsemen-group-${theme}-${width}-v10.png` });
      await page.getByText("Who is pointing maidens at the August meet?").evaluate((node) => node.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: `${shots}/horsemen-group-note-${theme}-${width}-v10.png` });
      await page.goto(`/horsemen/groups/${associationId}`);
      await expect(page.getByRole("heading", { name: "WABRA." })).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText("Annual meeting is in March.")).toBeVisible();
      await expect(page.getByRole("button", { name: "New announcement" })).toBeVisible();
      await expect(page.getByRole("link", { name: "office@example.test" })).toBeVisible();
      await expect(page.getByText("Up to 12 on camera.")).toBeVisible();
      await page.screenshot({ path: `${shots}/horsemen-association-${theme}-${width}-v10.png` });
      await page.getByRole("button", { name: "New announcement" }).click();
      await expect(page.getByRole("heading", { name: "New announcement" })).toBeVisible();
      await expect(page.getByPlaceholder("Write the announcement")).toBeVisible();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${shots}/horsemen-announce-${theme}-${width}-v10.png` });
      await page.getByRole("button", { name: "Close" }).click();
      await page.getByRole("radio", { name: "Dues" }).click();
      await expect(page.getByText("$75/year · 1 of 2 paid · $75 outstanding")).toBeVisible();
      await expect(page.getByRole("button", { name: "Mark paid" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
      await page.getByText("Rita Rider").evaluate((node) => node.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: `${shots}/horsemen-dues-${theme}-${width}-v10.png` });
    });
  }
}
