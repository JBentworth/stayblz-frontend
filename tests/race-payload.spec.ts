/** Race-entry payloads with mixed shapes still paint without stalling. */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

async function install(page: Page, board: unknown) {
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, member);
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
        picks: [{ id: "pick-0", horseName: "Hot Filly", sire: "Into Mischief", dam: "Sample Dam", claimingPrice: 10000, track: "Saratoga", raceNumber: "1", raceDate: "2026-12-26", sex: "filly" }],
        nearMisses: [],
        updatedAt: "2026-12-26T18:00:00.000Z",
      });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
    if (path === "/api/claim-game/board") return json(board);
    return json({});
  });
}

test("snake_case race entries still open with pedigree and do not stall", async ({ page }) => {
  await install(page, {
    entries: [
      {
        entry_id: "snake-1",
        horse_name: "Snake Filly",
        sire: "Into Mischief",
        dam: "Sample Dam",
        dam_sire: "Tapit",
        sex: "filly",
        track_name: "Gulfstream Park",
        race_number: 4,
        race_date: "2026-12-26",
        claiming_price: 16000,
        is_claiming: true,
      },
      { sire: "No Name Horse" },
      null,
    ],
    totalEntries: 1,
    tracks: ["Gulfstream Park"],
    dates: ["2026-12-26"],
  });
  await page.goto("/claim-game");
  await expect(page.getByText("Hot Filly")).toBeVisible({ timeout: 25_000 });
  await page.getByRole("tab", { name: "Race Entries" }).click();
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible();
  await expect(page.locator(".cg-entries").getByText("Snake Filly")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(".cg-entries .horse-pedigree-line")).toHaveText("Into Mischief x Sample Dam (Tapit)");
  await expect(page.getByText("Loading race entries…")).toHaveCount(0);
  await expect(page.getByText("No Name Horse")).toHaveCount(0);
});
