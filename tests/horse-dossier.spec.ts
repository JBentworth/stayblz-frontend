import { expect, test } from "@playwright/test";

const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJCZSBLb3p5IiwiYnJlZWQiOiIiLCJ0cmFpbmVyIjoiIiwic3RhcnRzIjpudWxsLCJ3aW5zIjpudWxsLCJwbGFjZXMiOm51bGwsImxvZyI6bnVsbH0";

const history = {
  code: "gallops",
  name: "Be Kozy",
  races: [
    { date: "2026-12-20", track: "Mahoning Valley", raceNumber: 5, status: "finished", finishPosition: 8, fieldSize: 8, raceClass: "CLAIMING", jockey: "Tomas B Tapaia", trainer: "Johanna Urieta", video: null },
    { date: "2026-11-18", track: "Mahoning Valley", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 8, raceClass: "Claiming", video: null },
    { date: "2026-11-18", track: "Mahoning Valley Race Course", raceNumber: 4, status: "finished", finishPosition: 4, raceClass: "Claiming", video: null },
    {
      date: "2026-10-12",
      track: "Belterra Park",
      raceNumber: 8,
      status: "finished",
      finishPosition: 2,
      raceClass: "Claiming",
      video: {
        youtubeId: "abcdefghijk",
        embedUrl: "https://www.youtube-nocookie.com/embed/abcdefghijk",
        thumbnailUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
        title: "RACE 8 PROGRAM 10 12 2026",
        videoKind: "race_replay",
        label: "Race replay",
      },
    },
  ],
  careerStats: { starts: 3, wins: 0, places: 1, shows: 0, earnings: 54139 },
  photo: null,
};

const claim = {
  stored: true,
  unavailable: false,
  horseName: "Be Kozy",
  nameLine: "Be Kozy (Tenkoz × Be Playful (Pure Prize))",
  pedigree: "Tenkoz × Be Playful (Pure Prize)",
  sire: "Tenkoz",
  dam: "Be Playful",
  damSire: "Pure Prize",
  sex: "filly",
  sexLine: "Sex: FILLY — breeding-future prospect.",
  breedingFutureLabel: "Breeding-future prospect",
  gelding: false,
  age: 4,
  updatedAt: "2026-12-19T05:34:08.569+00:00",
  reportGenerated: "2026-12-18 09:15 AM MT",
  entries: [{
    id: "abfc144b-e5f8-405a-b048-ff62bc9821cf",
    raceDate: "2026-12-20",
    trackName: "Mahoning Valley",
    raceNumber: 5,
    claimingPrice: 5000,
    ownBlackType: { confirmed: true, text: "At 2: 3rd Glacial Princess S.", status: "At 2: 3rd Glacial Princess S." },
    firstDamBlackType: { confirmed: true, text: "Dam black type", damName: "Be Playful", status: "Dam black type" },
    record: "10 sts: 2-1-4",
    earningsComparedWithTag: "Career earnings $54,139 (10.8x the $5,000 tag)",
    whyValue: "own black type; black-type first dam",
    vetsList: { checked: false, status: "Not checked", statusNote: "Not checked: long vet note" },
    notChecked: ["Equibase: not verified", "Vet's list: Not checked"],
  }],
  notChecked: ["claiming value"],
};

test("the flagged horse page is wide, merges duplicate starts, and keeps claiming value short", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === "/api/features") return route.fulfill({ json: { horseProfile: true } });
    if (path.endsWith("/share")) return route.fulfill({ json: { id: ID, name: "Be Kozy", breed: "Thoroughbred", trainer: "Johanna Urieta", sire: "Tenkoz", dam: "Be Playful", source: "race_data", code: "gallops" } });
    if (path.includes("/history")) return route.fulfill({ json: history });
    if (path.endsWith("/claim-value")) return route.fulfill({ json: claim });
    if (path.endsWith("/profile")) return route.fulfill({ status: 404, json: { error: "missing" } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Be Kozy" })).toBeVisible();
  await expect(page.getByText("Mahoning Valley Race Course")).toHaveCount(0);
  await expect(page.getByText("No replay available")).toHaveCount(0);
  await expect(page.getByText("2026-12-18 09:15 AM MT")).toHaveCount(0);
  await expect(page.getByText("Equibase: not verified")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Race replay" })).toBeVisible();
  await expect(page.getByText("CLAIMING PRICE")).toHaveCount(0);

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
    if (width >= 1280) {
      const box = await page.locator(".ph-wide").first().boundingBox();
      expect(box && box.width > 900, `${width}px uses the content width`).toBeTruthy();
    }
  }
});

test("the flag off horse page stays the narrow preview", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === "/api/features") return route.fulfill({ json: { horseProfile: false } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Be Kozy" })).toBeVisible();
  const box = await page.locator(".ph").first().boundingBox();
  expect(box && box.width <= 580).toBeTruthy();
});
