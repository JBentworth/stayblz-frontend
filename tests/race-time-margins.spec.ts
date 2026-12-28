import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ resultsArchive: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/stayblz-data/results") {
      return json({
        from: "2026-12-23",
        to: "2026-12-23",
        days: [
          {
            date: "2026-12-23",
            trackCount: 1,
            raceCount: 1,
            tracks: [
              {
                track: "Delta Downs",
                slug: "delta-downs",
                code: null,
                country: "us",
                breed: "thoroughbred",
                raceCode: "gallops",
                raceCount: 1,
                winners: [{ race: 1, horse: "First Horse", payout: "$4.00", label: "R1 First Horse $4.00" }],
                races: [
                  {
                    raceNumber: 1,
                    distance: "6f",
                    surface: "dirt",
                    trackCondition: "fast",
                    raceClass: "Claiming",
                    purse: "$10,000",
                    offTime: null,
                    finalTime: null,
                    starters: 3,
                    winner: "First Horse",
                    winPayout: "$4.00",
                    finishingOrder: [
                      { finish: 1, name: "First Horse", margin: null, odds: "2/1", jockey: "A Rider", trainer: "A Trainer" },
                      { finish: 2, name: "Second Horse", margin: "by no", odds: "5/1", jockey: "B Rider", trainer: "B Trainer" },
                      { finish: 3, name: "Third Horse", margin: "-no", odds: "8/1", jockey: "C Rider", trainer: "C Trainer" },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      });
    }
    if (path === "/api/stayblz-data/results/2026-12-23/delta-downs") {
      return json({
        date: "2026-12-23",
        track: "Delta Downs",
        slug: "delta-downs",
        races: [
          {
            raceNumber: 1,
            winner: "First Horse",
            finishingOrder: [
              { finish: 1, name: "First Horse", margin: null },
              { finish: 2, name: "Second Horse", margin: "by no" },
              { finish: 3, name: "Third Horse", margin: "-no" },
            ],
          },
        ],
      });
    }
    return json({});
  });
}

test("Delta Downs results show nose instead of raw no margins", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data?view=results&date=2026-12-23");
  await page.getByRole("button", { name: /Delta Downs/ }).click();
  await expect(page.locator("td", { hasText: "nose" }).first()).toBeVisible();
  await expect(page.getByText("by no")).toHaveCount(0);
  await expect(page.locator("td", { hasText: "-no" })).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/race-margins-1280.png`, fullPage: true, animations: "disabled" });
});
