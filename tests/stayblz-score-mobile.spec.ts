import { expect, test, type Page } from "@playwright/test";

const FORM_VALUE = "2 of the last 3 starts were in the money";
const ITM_NOTE = "52.2% in the money across 23 starts, after a 23-start sample shrink.";

const FACTORS = [
  { key: "earningsStartVsTag", label: "EARNINGS / START VS TAG", displayValue: "1.8× the $5,000 claiming tag", note: "Earned $9,140 per start against this tag.", tier: "strong", score: 16, maxWeight: 20 },
  { key: "formSoundnessWear", label: "FORM, SOUNDNESS & WEAR", displayValue: FORM_VALUE, note: FORM_VALUE, tier: "good", score: 11, maxWeight: 15 },
  { key: "consistencyItm", label: "CONSISTENCY (ITM %)", displayValue: "52.2% ITM", note: ITM_NOTE, tier: "good", score: 9, maxWeight: 15 },
  { key: "ownBlackType", label: "OWN BLACK TYPE", displayValue: "G3 placed", note: "Placed in a Grade 3 at Oaklawn.", tier: "good", score: 8, maxWeight: 15 },
  { key: "femaleFamily", label: "FEMALE FAMILY", displayValue: "Stakes-placed dam", note: "Dam produced two stakes horses.", tier: "neutral", score: 7, maxWeight: 15 },
  { key: "sireCommercialAppeal", label: "SIRE COMMERCIAL APPEAL", displayValue: "$80,000 sire", note: "Current advertised stud fee.", tier: "strong", score: 10, maxWeight: 10 },
  { key: "salesHistoryVsTag", label: "SALES HISTORY VS TAG", displayValue: "$45,000 yearling", note: "Last public sale was above this tag.", tier: "neutral", score: 6, maxWeight: 10 },
];

async function openScoreCard(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path.endsWith("/share")) {
      return route.fulfill({
        json: {
          horse: { id: "horse-score-mobile", name: "Lucky Heiress", sex: "Filly", breed: "Thoroughbred" },
          stayblzScore: 78,
          valueTier: 4,
          valueTierLabel: "Strong",
          dataConfidence: "medium",
          factorsOnFile: 7,
          factorsTotalCount: 7,
          sexTrackLabel: "fillies_mares",
          claimingLabel: "CLAIM FOR $5,000",
          scoreBreakdown: { factorsTotalCount: 7, factorsAvailableCount: 7, factors: FACTORS },
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto("/h/horse-score-mobile");
  await expect(page.getByRole("heading", { name: "Lucky Heiress" })).toBeVisible();
  const card = page.getByRole("region", { name: "Stayblz Score for Lucky Heiress" });
  await expect(card).toBeVisible();
  await page.getByRole("button", { name: "Show factor breakdown" }).click();
  await expect(card.locator(".ss-factor")).toHaveCount(7);
  return card;
}

async function assertFactorCardsStayReadable(page: Page, width: number) {
  const card = page.getByRole("region", { name: "Stayblz Score for Lucky Heiress" });
  const factors = card.locator(".ss-factor");
  await expect(factors).toHaveCount(7);
  for (let index = 0; index < 7; index += 1) {
    const factor = factors.nth(index);
    const label = factor.locator(".ss-factor-label");
    const value = factor.locator(".ss-factor-value");
    const labelBox = await label.boundingBox();
    const valueBox = await value.boundingBox();
    const cardBox = await factor.boundingBox();
    expect(labelBox, `${width}px factor ${index} label`).toBeTruthy();
    expect(valueBox, `${width}px factor ${index} value`).toBeTruthy();
    expect(cardBox, `${width}px factor ${index} card`).toBeTruthy();
    expect(labelBox!.width, `${width}px factor ${index} label width`).toBeGreaterThan(Math.min(140, cardBox!.width * 0.45));
    expect(labelBox!.height, `${width}px factor ${index} label height`).toBeLessThan(48);
    expect(valueBox!.width, `${width}px factor ${index} value width`).toBeGreaterThan(Math.min(140, cardBox!.width * 0.45));
    const wrap = await label.evaluate((node) => getComputedStyle(node).overflowWrap || getComputedStyle(node).wordBreak);
    expect(wrap === "anywhere" || wrap === "break-all", `${width}px factor ${index} wrap`).toBeFalsy();
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${width}px overflow`).toBeLessThanOrEqual(1);
}

test("7-factor cards stay readable on a 390px phone and format claim sex codes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const card = await openScoreCard(page);
  await expect(card.locator(".ss-basis")).toHaveText("CLAIM FOR $5,000");
  await expect(card.locator(".ss-track")).toHaveText("Fillies & Mares");
  await expect(card.getByText("fillies_mares")).toHaveCount(0);

  const form = card.locator(".ss-factor").filter({ hasText: "FORM, SOUNDNESS & WEAR" });
  await expect(form.locator(".ss-factor-value")).toHaveText(FORM_VALUE);
  await expect(form.locator(".ss-factor-note")).toHaveCount(0);
  await expect(form.getByText(FORM_VALUE)).toHaveCount(1);

  const consistency = card.locator(".ss-factor").filter({ hasText: "CONSISTENCY (ITM %)" });
  await expect(consistency.locator(".ss-factor-value")).toHaveText("52.2% ITM");
  await expect(consistency.locator(".ss-factor-note")).toHaveText(ITM_NOTE);

  await assertFactorCardsStayReadable(page, 390);

  await page.setViewportSize({ width: 375, height: 812 });
  await assertFactorCardsStayReadable(page, 375);

  await page.setViewportSize({ width: 767, height: 900 });
  await assertFactorCardsStayReadable(page, 767);

  await page.setViewportSize({ width: 1280, height: 900 });
  await assertFactorCardsStayReadable(page, 1280);
});
