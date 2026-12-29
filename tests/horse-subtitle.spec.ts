/** Horse names keep `Sire x Dam (Dam Sire)` under the name across signed-in surfaces. */
import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

async function signedIn(page: Page) {
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, member);
}

test("Claim Game pick cards show Sire x Dam (Dam Sire) and keep a partial line", async ({ page }) => {
  await signedIn(page);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/picks") {
      return json({
        picks: [
          {
            id: "full",
            horseName: "Hot Filly",
            sire: "Into Mischief",
            dam: "Sample Dam",
            damSire: "Tapit",
            sex: "filly",
            claimingPrice: 16000,
            track: "Gulfstream Park",
            raceNumber: "4",
            raceDate: "2026-12-26",
          },
          {
            id: "partial",
            horseName: "No Dam Sire",
            sire: "Tapit",
            dam: "Stormy Sunday",
            sex: "mare",
            claimingPrice: 12000,
            track: "Gulfstream Park",
            raceNumber: "5",
            raceDate: "2026-12-26",
          },
        ],
        nearMisses: [],
        updatedAt: "2026-12-26T18:00:00.000Z",
      });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
    if (path === "/api/claim-game/board") return json({ entries: [], totalEntries: 0, tracks: [], dates: [] });
    return json({});
  });
  await page.goto("/claim-game");
  await expect(page.getByText("Hot Filly")).toBeVisible({ timeout: 25_000 });
  await expect(page.locator(".horse-pedigree-line").filter({ hasText: "Into Mischief x Sample Dam (Tapit)" })).toBeVisible();
  await expect(page.locator(".horse-pedigree-line").filter({ hasText: "Tapit x Stormy Sunday" })).toBeVisible();
  await expect(page.getByText("Tapit x Stormy Sunday (")).toHaveCount(0);
});

test("My horses cards keep the pedigree line under the horse name", async ({ page }) => {
  await signedIn(page);
  const horse = {
    id: "horse-1",
    ownerId: member.id,
    name: "Midnight Ledger",
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: 2021,
    color: "Bay",
    sire: "Tapit",
    dam: "Untouched Talent",
    damSire: "Storm Cat",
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
    owner: { id: member.id, name: "Racing Member", headline: "", isFollowing: false, me: true },
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/community/me") {
      return json({
        settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
        person: { id: member.id, name: "Racing Member", headline: "", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
      });
    }
    if (path === `/api/community/people/${member.id}/horses`) return json({ horses: [horse], restricted: false });
    if (path === "/api/community/horse-invites") return json({ invites: [] });
    return json({});
  });
  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "Midnight Ledger" })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".horse-pedigree-line")).toHaveText("Tapit x Untouched Talent (Storm Cat)");
});

test("race starter cards read snake_case pedigree fields", async ({ page }) => {
  await signedIn(page);
  const date = today();
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return json({
        from: date,
        to: date,
        partial: false,
        meetings: [
          {
            date,
            raceCode: "gallops",
            timezone: "America/New_York",
            track: "Gulfstream Park",
            slug: "gulfstream-park",
            country: "us",
            abandoned: false,
            races: [
              {
                number: 4,
                name: "Gulfstream Allowance",
                distance: "1m",
                raceClass: "ALW",
                abandoned: false,
                startTime: `${date}T20:15:00Z`,
                timezone: "America/New_York",
                runners: 1,
                purse: 59000,
                conditions: "FOR FILLIES AND MARES THREE YEARS OLD AND UPWARD",
              },
            ],
          },
        ],
      });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      return json({
        form: {
          date,
          track: "Gulfstream Park",
          raceNumber: 4,
          raceName: "Gulfstream Allowance",
          distance: "1600m",
          condition: "Fast",
          weather: "Clear",
          raceClass: "ALW",
          abandoned: false,
          startTime: `${date}T20:15:00Z`,
          timezone: "America/New_York",
          prizeMoney: "59000",
          numberOfRunners: 1,
          runners: [
            {
              program_number: 3,
              horse_name: "Gulfstream Filly",
              sire: "Into Mischief",
              dam: "Sample Dam",
              dam_sire: "Tapit",
              jockey: "Irad Ortiz",
              trainer: "Todd Pletcher",
              sex: "F",
              scratched: false,
              badges: [],
            },
          ],
        },
        predictions: null,
        results: null,
      });
    }
    return json({});
  });
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Gulfstream Park/ }).first().click();
  await page.getByRole("button", { name: /R4 Gulfstream Allowance/ }).click();
  await expect(page.getByText("Gulfstream Filly")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".sd-eq-sub").filter({ hasText: "Into Mischief x Sample Dam (Tapit)" })).toBeVisible();
});
