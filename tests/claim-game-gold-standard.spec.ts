import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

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
    raceDate: "2026-12-27",
    claimingPrice: 16000,
    claimingLabel: "CLAIM FOR $16,000",
    sex: "F",
    age: 4,
    sire: "Creative Cause",
    dam: "American Story",
    damSire: "Ghostzapper",
    stayblzScore: 78,
    sexTrackLabel: "fillies_mares",
    scoreBreakdown: { factorsTotalCount: 7, factorsAvailableCount: 7, factors: FACTORS },
    ...partial,
  };
}

async function install(page: Page) {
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
            commercialValueEstimate: null,
            salePriceUsd: 45000,
            saleComps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
            comps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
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
        ],
      });
    }
    if (path === "/api/claim-game/watchlist" || path === "/api/claim-game/targets") {
      return json({
        items: [
          {
            id: "watch-sale",
            horseName: "Sale String Filly",
            raceDate: "2026-12-27",
            salePriceUsd: 45000,
            saleComps: [{ priceUsd: 45000, text: "KEESEP'24 hip 12 $45,000" }],
            commercialValueEstimate: null,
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
          commercialValueEstimate: null,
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
        dates: ["2026-12-27"],
      });
    }
    return json({});
  });
}

async function assertNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("auction sales history shows on Top Picks, Race Entries, and My Targets", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/claim-game?window=week");
  const pickCard = page.locator(".cg-pick").filter({ hasText: "Sale String Filly" });
  await expect(pickCard).toBeVisible({ timeout: 15_000 });
  await expect(pickCard.getByText("Comps pending")).toHaveCount(0);
  await expect(pickCard.locator(".cg-sales")).toContainText("KEESEP'24");
  await expect(pickCard.locator(".cg-sales")).toContainText("hip 12");
  await expect(pickCard.locator(".cg-claim-pill")).toHaveText("CLAIM FOR $16,000");
  await expect(pickCard.locator(".ss-basis")).toHaveCount(0);
  await expect(pickCard.locator(".ss-score")).toContainText("78");

  await page.getByRole("tab", { name: "Race Entries" }).click();
  const entry = page.locator(".cg-pick").filter({ hasText: "Hot Filly" });
  await expect(entry).toBeVisible({ timeout: 15_000 });
  await expect(entry.locator(".cg-sales")).toContainText("KEESEP'24");
  await expect(entry.getByText("Comps pending")).toHaveCount(0);
  await expect(entry.locator(".ss-score")).toContainText("82");
  await expect(entry.locator(".horse-pedigree-line")).toHaveClass(/is-wrap/);

  await page.getByRole("tab", { name: "My Targets" }).click();
  const target = page.locator(".cg-target").filter({ hasText: "Sale String Filly" });
  await expect(target).toBeVisible({ timeout: 10_000 });
  await expect(target.locator(".cg-sales")).toContainText("KEESEP'24");
  await expect(target.getByText("Comps pending")).toHaveCount(0);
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
  const form = score.locator(".ss-factor").filter({ hasText: "FORM, SOUNDNESS & WEAR" });
  await expect(form.locator(".ss-factor-value")).toHaveText("2 of the last 3 starts were in the money");
  await expect(form.locator(".ss-factor-note")).toHaveCount(0);
  const labelBox = await form.locator(".ss-factor-label").boundingBox();
  const valueBox = await form.locator(".ss-factor-value").boundingBox();
  const factorBox = await form.boundingBox();
  expect(labelBox && valueBox && factorBox).toBeTruthy();
  expect(labelBox!.width).toBeGreaterThan(Math.min(140, factorBox!.width * 0.45));
  expect(labelBox!.height).toBeLessThan(48);
  expect(valueBox!.y).toBeGreaterThanOrEqual(labelBox!.y + labelBox!.height - 1);
  const watch = card.getByRole("button", { name: /Watch/ });
  const watchBox = await watch.boundingBox();
  expect(watchBox?.height ?? 0).toBeGreaterThanOrEqual(44);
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
