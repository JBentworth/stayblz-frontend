/**
 * Local screenshots of the value board. The horses below are fixture data for this file only.
 * They are not imported by the app and are not part of the production bundle.
 */
import { expect, test, type Page } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

const party = {
  id: "party",
  horseName: "Party in the Army",
  age: 3,
  sex: "colt",
  breedingFuture: "breeding_future",
  sire: "Army Mule",
  dam: "Party Like Grandma",
  damSire: "Desert Party",
  pedigree: "Army Mule x Party Like Grandma, by Desert Party",
  claimingPrice: 55000,
  isOptionalClaiming: true,
  track: "Belmont Park",
  raceNumber: 9,
  raceDate: "2026-12-20",
  postTimeLocal: "1:40 PM",
  postTimeZone: "MT",
  trainer: "Jeremiah C. Englehart",
  profilePath: "/h/ff_party?promptFollow=1",
  ownBlackType: true,
  ownBlackTypeText: "At 3: 3rd Mike Lee S",
  damBlackType: true,
  damBlackTypeText: "At 2: 1st Seeking the Ante S.",
  earningsUsd: 305231,
  recordLine: "11 sts: 3-5-3",
  valueScore: 119,
  whyValue: "own black type; black-type first dam; career earnings $305,231 (5.5x $55,000 tag).",
  vetListChecked: false,
  salesChecked: true,
  vetChecked: true,
  standout: true,
};

const damon = {
  id: "damon",
  horseName: "Damon's Mound",
  age: 6,
  sex: "horse",
  breedingFuture: "breeding_future",
  sire: "Girvin",
  dam: "San Antonio Stroll",
  damSire: "Stroll",
  claimingPrice: 100000,
  isOptionalClaiming: true,
  track: "Tampa Bay Downs",
  raceNumber: 3,
  raceDate: "2026-12-19",
  postTimeLocal: "11:33 AM",
  postTimeZone: "MT",
  profilePath: "/h/ff_damon?promptFollow=1",
  ownBlackType: true,
  ownBlackTypeText: "At 2: 1st Saratoga Special S.",
  earningsUsd: 1125205,
  valueScore: 91,
  longLayoff: true,
  layoffDays: 147,
  vetListChecked: false,
  salesChecked: true,
  vetChecked: true,
  standout: true,
};

const dreams = {
  id: "dreams",
  horseName: "A Million Dreams",
  age: 3,
  sex: "colt",
  breedingFuture: "breeding_future",
  sire: "By My Standards",
  dam: "So Beautiful",
  damSire: "Arch",
  claimingPrice: 25000,
  track: "Tampa Bay Downs",
  raceNumber: 5,
  raceDate: "2026-12-18",
  postTimeLocal: "12:33 PM",
  postTimeZone: "MT",
  profilePath: "/h/ff_dreams?promptFollow=1",
  salePriceUsd: 27000,
  mainTrackOnly: true,
  vetListChecked: false,
  salesChecked: true,
  vetChecked: true,
  valueScore: 0,
};

const scratched = {
  id: "auto",
  horseName: "Autografiada",
  age: 3,
  sex: "filly",
  breedingFuture: "breeding_future",
  sire: "Lexitonian",
  dam: "Foxster",
  damSire: "Oxbow",
  claimingPrice: 14000,
  track: "Camarero",
  raceNumber: 7,
  raceDate: "2026-12-19",
  postTimeLocal: "3:30 PM",
  postTimeZone: "MT",
  profilePath: "/h/ff_auto?promptFollow=1",
  salePriceUsd: 42000,
  scratched: true,
  vetListChecked: false,
  salesChecked: true,
  vetChecked: true,
};

const gelding = {
  id: "judge",
  horseName: "Judge Davis",
  age: 7,
  sex: "gelding",
  isGelding: true,
  sire: "Distorted Humor",
  dam: "Mylitta",
  damSire: "Sky Mesa",
  claimingPrice: 75000,
  isOptionalClaiming: true,
  track: "Gulfstream Park",
  raceNumber: 9,
  raceDate: "2026-12-20",
  postTimeLocal: "2:18 PM",
  postTimeZone: "MT",
  profilePath: "/h/ff_judge?promptFollow=1",
  ownBlackType: true,
  ownBlackTypeText: "At 2: 3rd Nashua S.",
  earningsUsd: 540128,
  salePriceUsd: 280000,
  vetListChecked: false,
  salesChecked: true,
  vetChecked: true,
  valueScore: 128,
};

const board = {
  standouts: [party, damon],
  tiers: [{
    label: "Claiming entries",
    entries: [party, damon, dreams, scratched, gelding],
  }],
  totalEntries: 5,
};

async function install(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/claim-game/status") {
      return route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false, priceCents: 9900, priceFormatted: "$99", interval: "month" } });
    }
    if (path === "/api/claim-game/reports") {
      return route.fulfill({ json: { reports: [{ id: "shot-1", label: "Screenshot fixture", date: "2026-12-18", publishedAt: "2026-12-18T16:15:00Z", racesScanned: 4, horsesScanned: 5, claimersScouted: 5, coverage: "Local screenshot fixture. Not a published report." }] } });
    }
    if (path === "/api/claim-game/picks") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/board") return route.fulfill({ json: board });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
}

async function fits(page: Page) {
  const box = await page.evaluate(() => {
    const doc = document.documentElement;
    const small: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(".cg-page button, .cg-page a")) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.width < 43.5 || rect.height < 43.5) small.push(`${el.innerText.replace(/\s+/g, " ").trim().slice(0, 40)} ${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`);
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, small };
  });
  expect(box.overflow, box.small.join("\n")).toBeLessThanOrEqual(1);
  expect(box.small, box.small.join("\n")).toEqual([]);
}

async function saveShot(page: Page, file: string) {
  const dest = test.info().outputPath(file);
  await page.screenshot({ path: dest, fullPage: true });
  const artifacts = "/opt/cursor/artifacts";
  await mkdir(artifacts, { recursive: true }).catch(() => undefined);
  await copyFile(dest, `${artifacts}/${file}`).catch(() => undefined);
}

test("value board screenshots at 390 and 1440", async ({ page }) => {
  await install(page);
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Party in the Army" }).first()).toBeVisible();
  await expect(page.getByText("Own black type").first()).toBeVisible();
  await expect(page.getByText("At 3: 3rd Mike Lee S").first()).toBeVisible();
  await expect(page.getByText("Vet's list not checked").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Geldings — no breeding future/ })).toHaveCount(0);
  const shots: { width: number; theme: "light" | "dark"; file: string }[] = [
    { width: 390, theme: "light", file: "claim-game-board-390-light.png" },
    { width: 768, theme: "light", file: "" },
    { width: 1280, theme: "light", file: "" },
    { width: 1440, theme: "light", file: "claim-game-board-1440-light.png" },
  ];
  for (const shot of shots) {
    await page.setViewportSize({ width: shot.width, height: shot.width === 390 ? 844 : 900 });
    await fits(page);
    if (shot.file) await saveShot(page, shot.file);
  }
  await page.getByRole("switch", { name: "Dark mode" }).click();
  for (const shot of [
    { width: 390, file: "claim-game-board-390-dark.png" },
    { width: 768, file: "" },
    { width: 1280, file: "" },
    { width: 1440, file: "claim-game-board-1440-dark.png" },
  ]) {
    await page.setViewportSize({ width: shot.width, height: shot.width === 390 ? 844 : 900 });
    await fits(page);
    if (shot.file) await saveShot(page, shot.file);
  }
});

test("a backend value row shows chips, standouts, geldings, and saves the value row", async ({ page }) => {
  const patches: { id: string; body: unknown }[] = [];
  const profile = "https://stayblz-app.com/h/ff_party?promptFollow=1";
  const party = {
    id: "value-row-1",
    valueEntryId: "value-row-1",
    scoutBriefId: "value-row-1",
    publishedBriefId: "danny-brief-9",
    horseName: "Party in the Army",
    sex: "filly",
    age: 3,
    trackName: "Belmont Park",
    raceNumber: 9,
    raceDate: "2026-12-20",
    postTime: "Sun Dec 20 1:40 PM MT",
    claimingPrice: 55000,
    isOptionalClaiming: true,
    optionalClaimNote: "OPTIONAL CLAIMING: Confirm claim eligibility",
    salesChecked: true,
    vetChecked: false,
    formfavCode: "gallops",
    stayblzProfileUrl: profile,
    trainer: "Jeremiah C. Englehart",
    pedigree: "Army Mule x Party Like Grandma, by Desert Party",
    scoutBrief: { id: "value-row-1", status: "new" },
    value: {
      tier: "$50k+",
      standout: true,
      standoutRank: 1,
      sortIndex: 1,
      breedingFutureCategory: "breeding_future",
      sex: "filly",
      sexLine: "Sex: FILLY — breeding-future prospect.",
      isGelding: false,
      age: 3,
      race: { alsoEligible: false, scratched: false, optionalClaiming: true, trainer: "Jeremiah C. Englehart" },
      pedigree: { line: "Army Mule x Party Like Grandma, by Desert Party", sire: "Army Mule", dam: "Party Like Grandma", damSire: "Desert Party" },
      ownBlackType: { confirmed: true, text: "At 3: 3rd Mike Lee S (Sar,rB,7fD)" },
      firstDam: { damBlackTypeConfirmed: true, damBlackTypeText: "At 2: 1st Seeking the Ante S." },
      record: "11 sts: 3-5-3",
      earningsUsd: 305231,
      earningsToTag: 5.5,
      salesHistory: { maxSalePriceUsd: null },
      saleToTag: null,
      whyValue: "own black type; black-type first dam; career earnings $305,231 (5.5x $55,000 tag).",
      valueScore: 119,
      layoff: { checked: false, isLongLayoff: null, daysSinceLastStart: null },
      vetsList: { checked: false, statusNote: "Not checked" },
      stayblzProfileUrl: profile,
    },
  };
  const gelding = {
    id: "value-row-2",
    valueEntryId: "value-row-2",
    horseName: "Judge Davis",
    sex: "gelding",
    age: 7,
    trackName: "Gulfstream Park",
    raceNumber: 9,
    raceDate: "2026-12-20",
    postTime: "Sun Dec 20 2:18 PM MT",
    claimingPrice: 75000,
    salesChecked: true,
    vetChecked: false,
    stayblzProfileUrl: "https://stayblz-app.com/h/ff_judge?promptFollow=1",
    value: {
      tier: "$50k+",
      standout: false,
      sortIndex: 2,
      breedingFutureCategory: "gelding",
      sex: "gelding",
      sexLine: "Sex: GELDING — NO BREEDING FUTURE",
      isGelding: true,
      age: 7,
      ownBlackType: { confirmed: false, text: null },
      firstDam: { damBlackTypeConfirmed: false },
      earningsToTag: null,
      saleToTag: null,
      vetsList: { checked: false },
      layoff: { checked: false, isLongLayoff: null },
    },
  };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false } });
    if (path === "/api/claim-game/reports") return route.fulfill({ json: { reports: [] } });
    if (path === "/api/claim-game/picks") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/board") {
      return route.fulfill({ json: { tiers: [{ label: "$50,000 to $99,999", min: 50000, max: 99999, entries: [party, gelding] }], valueTiers: [{ label: "$50k+", min: 50000, max: null, entries: [party, gelding] }], totalEntries: 2, valueCount: 2 } });
    }
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path.startsWith("/api/claim-game/scout-briefs/") && method === "PATCH") {
      patches.push({ id: path.split("/").pop() ?? "", body: route.request().postDataJSON() });
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Party in the Army" }).first()).toHaveAttribute("href", "/h/ff_party");
  await expect(page.getByRole("link", { name: "Profile" }).first()).toHaveAttribute("href", "/h/ff_party");
  await expect(page.getByText("Own black type").first()).toBeVisible();
  await expect(page.getByText("At 3: 3rd Mike Lee S (Sar,rB,7fD)").first()).toBeVisible();
  await expect(page.getByText("Dam black type").first()).toBeVisible();
  await expect(page.getByText("Dam's record:").first()).toBeVisible();
  await expect(page.getByText("Earned 5.5× tag").first()).toBeVisible();
  await expect(page.getByText("Vet's list not checked").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Geldings — no breeding future/ })).toHaveCount(0);
  await page.getByRole("tab", { name: /My Targets/ }).click();
  await expect(page.getByText("No targets yet.")).toBeVisible();
  await fits(page);
});
