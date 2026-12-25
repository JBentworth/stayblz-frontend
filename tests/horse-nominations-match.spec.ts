import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HORSE = "d93b001a-1111-4111-8111-111111111111";

const member = {
  id: USER,
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

const races = [
  { raceId: "race-1", raceName: "Idaho Bred Maturity", amountCents: 50000, dueOn: "2026-12-28" },
  { raceId: "race-2", raceName: "Idaho Cup Derby", amountCents: 60000, dueOn: "2026-12-29" },
  { raceId: "race-3", raceName: "Idaho Cup Distaff", amountCents: 55000, dueOn: "2026-12-30" },
  { raceId: "race-4", raceName: "Idaho Cup Sprint", amountCents: 48000, dueOn: "2026-12-31" },
  { raceId: "race-5", raceName: "Idaho Cup Classic", amountCents: 40000, dueOn: "2026-12-31" },
];

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ nominationsCalendar: true, workoutVideos: false });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === `/api/community/horses/${HORSE}`) {
      return json({
        horse: {
          id: HORSE,
          ownerId: USER,
          name: "Sb Hoonagain",
          breed: "Quarter Horse",
          sex: "gelding",
          foaledYear: 2022,
          status: "training",
          visibility: "members",
          stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
          mine: true,
          role: "lead",
          images: [],
          records: [],
          owner: { id: USER, name: "Owner User", headline: "", isFollowing: false, me: true },
          owners: [],
        },
      });
    }
    if (path === `/api/community/horses/${HORSE}/posts`) return json({ posts: [], next: null });
    if (path === `/api/nominations/horses/${HORSE}/nominations`) return json({ canEdit: true, nominations: [] });
    if (path === `/api/nominations/horses/${HORSE}/schedule`) {
      return json({
        items: races.map((race, index) => ({
          horseId: HORSE,
          raceId: race.raceId,
          raceName: race.raceName,
          trackName: "Les Bois Park",
          deadlineId: `deadline-${index + 1}`,
          label: "Nomination payment",
          eventKind: "deadline",
          dueOn: race.dueOn,
          amountCents: race.amountCents,
          paymentStatus: "unpaid",
          payeeName: "Idaho Bred",
        })),
      });
    }
    if (path === `/api/nominations/horses/${HORSE}/suggestions`) return json({ eligible: [], unclear: [], gaps: [] });
    return json({});
  });
}

test("the horse header and Nominations tab use the same schedule nominations", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Sb Hoonagain" })).toBeVisible();
  const strip = page.locator(".nom-year-strip");
  await expect(strip).toContainText("5 races");
  await expect(strip).toContainText("Idaho Bred Maturity");
  await expect(strip).toContainText("$2,530");
  await expect(page.getByText("Not nominated to any races yet.")).toHaveCount(0);
  await expect(page.locator("#nominations")).toContainText("Idaho Bred Maturity");
  await expect(page.locator("#nominations")).toContainText("Idaho Cup Classic");
  await page.screenshot({ path: `${SHOTS}/horse-nominations-match-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".nom-year-strip")).toContainText("5 races");
  await expect(page.getByText("Not nominated to any races yet.")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/horse-nominations-match-390.png`, fullPage: true, animations: "disabled" });
});
