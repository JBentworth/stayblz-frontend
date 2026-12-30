import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const fixtureNow = new Date("2026-12-27T18:00:00Z");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(fixtureNow);

const FACTORS = [
  { key: "earningsStartVsTag", label: "EARNINGS / START VS TAG", displayValue: "1.8× the $5,000 claiming tag", note: "Earned $9,140 per start against this tag.", tier: "strong", score: 16, maxWeight: 20 },
  { key: "formSoundnessWear", label: "FORM, SOUNDNESS & WEAR", displayValue: "2 of the last 3 starts were in the money", note: "2 of the last 3 starts were in the money", tier: "good", score: 11, maxWeight: 15 },
  { key: "consistencyItm", label: "CONSISTENCY (ITM %)", displayValue: "52.2% ITM", note: "52.2% in the money across 23 starts, after a 23-start sample shrink.", tier: "good", score: 9, maxWeight: 15 },
  { key: "ownBlackType", label: "OWN BLACK TYPE", displayValue: "G3 placed", note: "Placed in a Grade 3 at Oaklawn.", tier: "good", score: 8, maxWeight: 15 },
  { key: "femaleFamily", label: "FEMALE FAMILY", displayValue: "Stakes-placed dam", note: "Dam produced two stakes horses.", tier: "neutral", score: 7, maxWeight: 15 },
  { key: "sireCommercialAppeal", label: "SIRE COMMERCIAL APPEAL", displayValue: "$80,000 sire", note: "Current advertised stud fee.", tier: "strong", score: 10, maxWeight: 10 },
  { key: "salesHistoryVsTag", label: "SALES HISTORY VS TAG", displayValue: "$45,000 yearling", note: "Last public sale was above this tag.", tier: "neutral", score: 6, maxWeight: 10 },
];

function pick(partial: Record<string, unknown>) {
  return {
    track: "Oaklawn Park",
    raceNumber: 5,
    raceDate: today,
    claimingPrice: 16000,
    claimingLabel: "CLAIM FOR $16,000",
    sex: "F",
    age: 4,
    sire: "Creative Cause",
    dam: "American Story",
    damSire: "Ghostzapper",
    stayblzScore: 78,
    sexTrackLabel: "fillies_mares",
    careerStarts: 12,
    recordText: "12-4-3-2",
    earningsUsd: 91400,
    purse: 42000,
    salesHistoryText: "KEESEP'24 hip 12 $45,000",
    salesHistory: { salesPq: "KEESEP'24 hip 12 $45,000", catalogSales: "OBS April 2yo $25k", maxSalePriceUsd: 45000 },
    scoreBreakdown: { factorsTotalCount: 7, factorsAvailableCount: 7, factors: FACTORS },
    ...partial,
  };
}

async function install(page: Page) {
  // The fixtures use Dec 27, 2026 race dates. Pin the page clock to that day so targets dated Dec 27
  // stay current instead of moving to Past races once the real date rolls past Dec 27.
  await page.clock.setFixedTime(fixtureNow);
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, member);

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/picks") {
      return json({
        window: "week",
        picks: [
          pick({
            id: "sale-1",
            horseName: "Sale String Filly",
            commercialValueEstimate: { lowUsd: 40000, highUsd: 55000, label: "$40,000–$55,000" },
            salePriceUsd: 45000,
            saleComps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
            comps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }, { priceUsd: 25000, text: "OBS April 2yo $25k" }],
            isOptionalClaiming: false,
          }),
          pick({
            id: "opt-1",
            horseName: "Optional Claim Filly",
            stayblzScore: 61,
            isOptionalClaiming: true,
            optionalClaimNote: "Maiden-optional — confirm claim eligibility",
            commercialValueEstimate: { lowUsd: 40000, highUsd: 55000 },
          }),
          pick({
            id: "thin-1",
            horseName: "Thin Card Filly",
            stayblzScore: 55,
            earningsUsd: null,
            careerStarts: null,
            recordText: "",
            salesHistoryText: "",
            salesHistory: null,
            salePriceUsd: null,
            saleComps: [],
            comps: [],
            scoreBreakdown: { factorsTotalCount: 7, factorsAvailableCount: 0, factors: [] },
            commercialValueEstimate: { lowUsd: 36300, highUsd: 62000, vsClaimPct: 207, basis: "Racing residual" },
          }),
        ],
      });
    }
    if (path === "/api/claim-game/watchlist" || path === "/api/claim-game/targets") {
      return json({
        items: [
          {
            id: "watch-sale",
            horseName: "Sale String Filly",
            raceDate: today,
            salePriceUsd: 45000,
            salesHistoryText: "KEESEP'24 hip 12 $45,000",
            salesHistory: { salesPq: "KEESEP'24 hip 12 $45,000", catalogSales: "OBS April 2yo $25k", maxSalePriceUsd: 45000 },
            earningsUsd: 91400,
            saleComps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
            comps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
            commercialValueEstimate: { lowUsd: 40000, highUsd: 55000, label: "$40,000–$55,000" },
            stayblzScore: 78,
          },
        ],
      });
    }
    if (path === "/api/claim-game/board") {
      const minScore = Number(url.searchParams.get("minScore") ?? "0") || 0;
      const optionalClaiming = (url.searchParams.get("optionalClaiming") ?? "").toLowerCase();
      const optionalOnly = url.searchParams.get("optionalOnly") === "1" || optionalClaiming === "1" || optionalClaiming === "optional";
      const excludeOptional = url.searchParams.get("excludeOptional") === "1" || optionalClaiming === "0" || optionalClaiming === "straight";
      const rows = [
        pick({
          id: "entry-hot",
          horseName: "Hot Filly",
          stayblzScore: 82,
          isClaiming: true,
          salePriceUsd: 45000,
          saleComps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
          comps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }, { priceUsd: 25000, text: "OBS April 2yo $25k" }],
          commercialValueEstimate: { lowUsd: 40000, highUsd: 55000, label: "$40,000–$55,000" },
        }),
        pick({
          id: "entry-opt",
          horseName: "Optional Mare",
          stayblzScore: 64,
          isOptionalClaiming: true,
          optionalClaimNote: "Maiden-optional — confirm claim eligibility",
          claimingPrice: 10000,
        }),
        pick({
          id: "entry-low",
          horseName: "Low Colt",
          stayblzScore: 40,
          sex: "C",
          sexTrackLabel: "intact_males",
        }),
        pick({
          id: "entry-blank",
          horseName: "Unscored Gelding",
          stayblzScore: null,
          sex: "G",
          sexTrackLabel: "geldings",
        }),
      ].filter((row) => {
        if (minScore > 0 && (row.stayblzScore == null || Number(row.stayblzScore) < minScore)) return false;
        if (optionalOnly && row.isOptionalClaiming !== true) return false;
        if (excludeOptional && row.isOptionalClaiming === true) return false;
        return true;
      });
      return json({
        entries: rows,
        totalEntries: minScore > 0 || optionalOnly || excludeOptional ? rows.length : 40,
        hasMore: !(minScore > 0 || optionalOnly || excludeOptional),
        tracks: ["Oaklawn Park"],
        dates: [today],
      });
    }
    return json({});
  });
}

async function assertNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function assertSalesCard(card: ReturnType<Page["locator"]>) {
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByText("Comps pending")).toHaveCount(0);
  await expect(card.locator(".cg-sales")).toContainText("KEESEP'24");
  await expect(card.locator(".cg-sales")).toContainText("hip 12");
  await expect(card.getByText("$40,000–$55,000")).toBeVisible();
  const overflow = await card.evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("auction sales history shows on Top Picks, Race Entries, and My Targets", async ({ page }) => {
  await install(page);
  for (const width of [1280, 390] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/claim-game?window=week");
    const pickCard = page.locator(".cg-pick").filter({ hasText: "Sale String Filly" });
    await assertSalesCard(pickCard);
    await expect(pickCard.locator(".cg-claim-pill")).toHaveText("CLAIM FOR $16,000");
    await expect(pickCard.locator(".cg-claim-pill")).toHaveCount(1);
    await expect(pickCard.getByText("CLAIM FOR $16,000")).toHaveCount(1);
    await expect(pickCard.locator(".ss-basis")).toHaveCount(0);
    await expect(pickCard.locator(".ss-score")).toContainText("78");
    await expect(pickCard).toContainText(/Earned|\$91,400|Earnings/);
    await assertNoOverflow(page);

    await page.getByRole("tab", { name: "Race Entries" }).click();
    const entry = page.locator(".cg-pick").filter({ hasText: "Hot Filly" });
    await assertSalesCard(entry);
    await expect(entry.locator(".ss-score")).toContainText("82");
    await expect(entry.locator(".horse-pedigree-line")).toHaveClass(/is-wrap/);
    await assertNoOverflow(page);

    await page.getByRole("tab", { name: "My Targets" }).click();
    const target = page.locator(".cg-target").filter({ hasText: "Sale String Filly" });
    await assertSalesCard(target);
    await assertNoOverflow(page);
  }
});

test("Race Entries minimum score slider and optional claimers work at 390px", async ({ page }) => {
  const boardUrls: URL[] = [];
  await install(page);
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/claim-game/board") boardUrls.push(url);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game?tab=entries");
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Hot Filly")).toBeVisible();
  await expect(page.getByText("Unscored Gelding")).toBeVisible();
  await expect(page.locator(".cg-score-readout")).toHaveText("Any");

  const slider = page.getByRole("slider", { name: "Minimum Score" });
  await slider.fill("60");
  await expect(page.locator(".cg-score-readout")).toHaveText("60+");
  await expect(page.getByText("Hot Filly")).toBeVisible();
  await expect(page.getByText("Optional Mare")).toBeVisible();
  await expect(page.getByText("Low Colt")).toHaveCount(0);
  await expect(page.getByText("Unscored Gelding")).toHaveCount(0);
  await expect(page).toHaveURL(/minScore=60/);
  await expect.poll(() => boardUrls.some((url) => url.searchParams.get("minScore") === "60" && url.searchParams.get("limit") === "15" && url.searchParams.get("offset") === "0")).toBe(true);
  expect(boardUrls.some((url) => url.searchParams.get("limit") === "500")).toBe(false);

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.locator(".cg-score-readout")).toHaveText("Any");
  await expect(page.getByText("Low Colt")).toBeVisible();

  await page.getByRole("radio", { name: "Straight claiming" }).click();
  await expect(page.getByText("Optional Mare")).toHaveCount(0);
  await expect(page.getByText("Hot Filly")).toBeVisible();
  await expect.poll(() => boardUrls.some((url) => url.searchParams.get("optionalClaiming") === "straight" && url.searchParams.get("limit") === "15")).toBe(true);
  await page.getByRole("radio", { name: "Optional only" }).click();
  await expect(page.getByText("Optional Mare")).toBeVisible();
  await expect(page.getByText("Hot Filly")).toHaveCount(0);
  await expect.poll(() => boardUrls.some((url) => url.searchParams.get("optionalClaiming") === "optional" && url.searchParams.get("limit") === "15")).toBe(true);
  await expect(page.locator(".cg-chip.is-caution")).toContainText("Maiden-optional");
  const pedigree = page.locator(".cg-pick").filter({ hasText: "Optional Mare" }).locator(".horse-pedigree-line");
  await expect(pedigree).toHaveClass(/is-wrap/);
  await expect(pedigree).toContainText("Creative Cause");
  await assertNoOverflow(page);

  const sliderBox = await slider.boundingBox();
  expect(sliderBox?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test("Claim Game score cards stay stacked and readable on a 390px phone", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game?window=week");
  const card = page.locator(".cg-pick").filter({ hasText: "Sale String Filly" });
  await expect(card).toBeVisible({ timeout: 15_000 });
  const score = card.getByRole("region", { name: "Stayblz Score for Sale String Filly" });
  await expect(card.locator(".cg-claim-pill")).toHaveText("CLAIM FOR $16,000");
  await expect(score.locator(".ss-basis")).toHaveCount(0);
  await expect(card.locator(".horse-pedigree-line")).toHaveClass(/is-wrap/);
  await expect(score.locator(".ss-track")).toHaveText("Fillies & Mares");
  await expect(score.getByText("fillies_mares")).toHaveCount(0);
  await expect(score.locator(".cg-overall-grade")).toHaveText("B+");
  await expect(score.locator(".ss-score")).toContainText("78");
  await expect(score.getByText("Not on file (neutral)")).toHaveCount(0);
  await expect(score.locator(".ss-factor")).toHaveCount(0);
  const record = score.locator(".cg-grade-row").filter({ hasText: "Race Record" });
  await expect(record.locator(".cg-grade-detail")).toContainText("12-4-3-2");
  const labelBox = await record.locator(".cg-grade-label").boundingBox();
  const valueBox = await record.locator(".cg-grade-detail").boundingBox();
  const factorBox = await record.boundingBox();
  expect(labelBox && valueBox && factorBox).toBeTruthy();
  expect(labelBox!.height).toBeLessThan(48);
  expect(valueBox!.width).toBeGreaterThan(Math.min(140, factorBox!.width * 0.45));
  expect(valueBox!.y).toBeGreaterThanOrEqual(labelBox!.y + labelBox!.height - 1);
  const watch = card.getByRole("button", { name: /Watch/ });
  const watchBox = await watch.boundingBox();
  expect(Math.round(watchBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await assertNoOverflow(page);

  await page.goto("/claim-game?tab=entries");
  await expect(page.getByText("Low Colt")).toBeVisible({ timeout: 15_000 });
  const low = page.locator(".cg-pick").filter({ hasText: "Low Colt" });
  await expect(low.locator(".ss-track")).toHaveText("Intact Males");
  await page.getByRole("tab", { name: "Top 20 Picks" }).click();
  await page.getByRole("radio", { name: "Optional only" }).click();
  await expect(page.getByText("Optional Claim Filly")).toBeVisible();
  await expect(page.getByText("Sale String Filly")).toHaveCount(0);
  await expect(page.locator(".cg-chip.is-caution")).toContainText("Maiden-optional");
});

test("five-category grades hide empty Not on file boxes and keep commercial value", async ({ page }) => {
  await install(page);
  for (const width of [1280, 390] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/claim-game?window=week");
    const card = page.locator(".cg-pick").filter({ hasText: "Sale String Filly" });
    await expect(card).toBeVisible({ timeout: 15_000 });
    const score = card.getByRole("region", { name: "Stayblz Score for Sale String Filly" });
    await expect(score.locator(".cg-overall-grade")).toHaveText("B+");
    await expect(score.locator(".ss-score")).toContainText("78");
    await expect(score.getByText(/Based on \d+ categor/)).toBeVisible();
    await expect(score.getByText("Not on file (neutral)")).toHaveCount(0);
    await expect(score.getByText("0 of 7 factors on file")).toHaveCount(0);
    await expect(score.locator(".cg-grade-row")).not.toHaveCount(0);
    await expect(card.locator(".cg-commercial")).toContainText("Est. commercial value");
    await expect(card.getByText("$40,000–$55,000")).toBeVisible();
    await expect(card.locator(".cg-claim-pill")).toHaveCount(1);
    await expect(card.getByRole("table")).toHaveCount(0);
    await expect(card.locator(".cg-upcoming")).toContainText("Upcoming race");
    await expect(card.locator(".cg-pick-meta")).toContainText("4yo • Filly");
    await expect(card.getByText("America/")).toHaveCount(0);
    await expect(card.getByText(/Risks:/)).toHaveCount(0);
    const commercial = card.locator(".cg-commercial");
    const grades = score.locator(".cg-grade-list");
    const commercialBox = await commercial.boundingBox();
    const gradesBox = await grades.boundingBox();
    expect(commercialBox && gradesBox).toBeTruthy();
    expect(commercialBox!.y).toBeGreaterThanOrEqual(gradesBox!.y + gradesBox!.height - 1);
    await assertNoOverflow(page);

    const thin = page.locator(".cg-pick").filter({ hasText: "Thin Card Filly" });
    await expect(thin).toBeVisible();
    await expect(thin.getByText("Not on file (neutral)")).toHaveCount(0);
    await expect(thin.locator(".cg-grade-missing")).toContainText("Not on file:");
    await expect(thin.locator(".cg-commercial-label")).toHaveText("$36.3K – $62K");
    await expect(thin.locator(".cg-grade-row").filter({ hasText: "Auction Market" })).toHaveCount(0);
    await assertNoOverflow(page);

    await page.getByRole("tab", { name: "Race Entries" }).click();
    const entry = page.locator(".cg-pick").filter({ hasText: "Hot Filly" });
    await expect(entry.locator(".cg-overall-grade")).toBeVisible();
    await expect(entry.locator(".ss-score")).toContainText("82");
    await expect(entry.getByText("Not on file (neutral)")).toHaveCount(0);
    await expect(entry.locator(".cg-commercial")).toBeVisible();
    await assertNoOverflow(page);

    await page.getByRole("tab", { name: "My Targets" }).click();
    const target = page.locator(".cg-target").filter({ hasText: "Sale String Filly" });
    await expect(target.locator(".cg-overall-grade")).toHaveText("B+");
    await expect(target.locator(".ss-score")).toContainText("78");
    await expect(target.getByText("Not on file (neutral)")).toHaveCount(0);
    await expect(target.locator(".cg-commercial")).toBeVisible();
    await assertNoOverflow(page);
  }
});

async function hitTarget(page: Page, locator: ReturnType<Page["locator"]>) {
  const box = await locator.boundingBox();
  expect(box).toBeTruthy();
  const points = [
    { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 },
    { x: box!.x + 6, y: box!.y + 6 },
    { x: box!.x + box!.width - 6, y: box!.y + box!.height - 6 },
  ];
  let last = { tag: "", text: "", cls: "" };
  for (const point of points) {
    last = await page.evaluate(({ x, y }) => {
      const node = document.elementFromPoint(x, y);
      if (!node) return { tag: "", text: "", cls: "" };
      const button = node.closest("button");
      return {
        tag: (button ?? node).tagName,
        text: ((button ?? node).getAttribute("aria-label") || (button ?? node).textContent || "").replace(/\s+/g, " ").trim(),
        cls: String((button ?? node).className),
      };
    }, point);
    expect(last.tag, `hit at ${point.x},${point.y}`).toBe("BUTTON");
  }
  return last;
}

test("390px rule chips stay 44px and Race Entries / Optional only receive taps", async ({ page }) => {
  await install(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "stayblz.claimGame.scoutRules",
      JSON.stringify({ sexes: ["horse_colt", "mare_filly"], blackType: "own_only", maxStarts: 10, maxClaimTag: 25000, maxAge: 6 }),
    );
  });
  await page.route("**/api/claim-game/preferences", async (route) => {
    await route.fulfill({
      json: {
        rules: {
          allowedSexes: ["colt_horse", "filly_mare"],
          blackType: "own_only",
          maxStarts: 10,
          maxClaimPrice: 25000,
          maxAge: 6,
        },
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game?window=week");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".cg-rule-chip")).toHaveCount(5);
  for (const chip of await page.locator(".cg-rule-chip").all()) {
    const box = await chip.boundingBox();
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
    expect(Math.round(box?.width ?? 0)).toBeGreaterThanOrEqual(44);
  }
  const scout = page.getByRole("button", { name: "Scout Rules" });
  expect(Math.round((await scout.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);

  const raceTab = page.getByRole("tab", { name: "Race Entries" });
  const raceHit = await hitTarget(page, raceTab);
  expect(raceHit?.text).toContain("Race Entries");
  const optionalPicks = page.getByRole("radio", { name: "Optional only" });
  const optionalHit = await hitTarget(page, optionalPicks);
  expect(optionalHit?.text).toContain("Optional only");

  await raceTab.click();
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible({ timeout: 15_000 });
  const raceHitAgain = await hitTarget(page, raceTab);
  expect(raceHitAgain?.text).toContain("Race Entries");
  const optionalEntries = page.getByRole("radio", { name: "Optional only" });
  await optionalEntries.scrollIntoViewIfNeeded();
  const optionalEntriesHit = await hitTarget(page, optionalEntries);
  expect(optionalEntriesHit?.text).toContain("Optional only");
  await optionalEntries.click();
  await expect(page.getByText("Optional Mare")).toBeVisible();
  await expect(page.getByText("Hot Filly")).toHaveCount(0);

  const orb = page.locator(".ai-ask");
  await expect(orb).toBeVisible();
  const orbBox = await orb.boundingBox();
  const optionalBox = await optionalEntries.boundingBox();
  expect(orbBox && optionalBox).toBeTruthy();
  const overlap = !(
    optionalBox!.x + optionalBox!.width <= orbBox!.x
    || orbBox!.x + orbBox!.width <= optionalBox!.x
    || optionalBox!.y + optionalBox!.height <= orbBox!.y
    || orbBox!.y + orbBox!.height <= optionalBox!.y
  );
  expect(overlap).toBeFalsy();
  await assertNoOverflow(page);
});
