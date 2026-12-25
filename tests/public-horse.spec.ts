import { expect, test } from "@playwright/test";

const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJHdW5zIExvYWRlZCIsImJyZWVkIjoiVGhvcm91Z2hicmVkIiwidHJhaW5lciI6IlNhZmZpZSBBIEpvc2VwaCBKciIsInN0YXJ0cyI6MSwid2lucyI6MSwicGxhY2VzIjoxLCJsb2ciOjF9";

test("a shared race-data horse name appears while the session check is still waiting", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") {
      await new Promise((resolve) => setTimeout(resolve, 4000));
      return route.fulfill({ json: { user: null } });
    }
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Guns Loaded" })).toBeVisible({ timeout: 2500 });
  await expect(page.getByText("Opening Stayblz")).toHaveCount(0);
});

test("a shared race-data horse previews without the API and keeps the referral", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${ID}?ref=member-1&utm_source=copy&utm_medium=referral&utm_campaign=horse_share`);
  await expect(page.getByRole("heading", { name: "Guns Loaded" })).toBeVisible();
  await expect(page.getByText("Race data", { exact: true })).toBeVisible();
  await expect(page.getByText("Trainer Saffie A Joseph Jr")).toBeVisible();
  await expect(page.getByText("1 race in the log")).toBeVisible();
  const cta = page.getByRole("link", { name: "Create a free Stayblz account" });
  await expect(cta).toHaveAttribute("href", /ref=member-1/);
  await expect(cta).toHaveAttribute("href", /returnTo=/);
  await expect(cta).toHaveAttribute("href", /promptFollow/);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in to nominate" })).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  const follow = page.locator(".ph-actions").getByRole("link", { name: "Follow", exact: true });
  await expect(follow).toBeVisible();
  await expect(follow).toHaveAttribute("href", /\/login\?/);
  await expect(follow).toHaveAttribute("href", /returnTo=/);
  await expect(follow).toHaveAttribute("href", /promptFollow/);

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
    const box = await cta.boundingBox();
    expect(box && box.height >= 44, `${width}px tap`).toBeTruthy();
    const followBox = await follow.boundingBox();
    expect(followBox && followBox.height >= 44, `${width}px follow`).toBeTruthy();
  }
});

test("a public horse profile shows Stayblz Score from the share payload", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path.endsWith("/share")) {
      return route.fulfill({
        json: {
          horse: { id: "horse-score-1", name: "Lucky Heiress", sex: "Filly", breed: "Thoroughbred" },
          stayblzScore: 78,
          valueTier: 4,
          valueTierLabel: "Strong",
          dataConfidence: "medium",
          factorsOnFile: 6,
          factorsTotalCount: 7,
          sexTrackLabel: "Fillies & Mares",
          claimingTagBasis: "Scored against the $62,500 tag",
          scoreBreakdown: {
            factorsTotalCount: 7,
            factorsAvailableCount: 6,
            factors: [
              { key: "earningsStartVsTag", displayValue: "1.8× tag", tier: "strong", score: 16, maxWeight: 20 },
              { key: "formSoundnessWear", displayValue: "Recent 2nd", tier: "good", score: 11, maxWeight: 15 },
              { key: "consistencyItm", displayValue: "48% ITM", tier: "good", score: 9, maxWeight: 15 },
              { key: "ownBlackType", displayValue: "G3 placed", tier: "good", score: 8, maxWeight: 15 },
              { key: "femaleFamily", displayValue: "", tier: "unavailable" },
              { key: "sireCommercialAppeal", displayValue: "$80,000 sire", tier: "strong", score: 10, maxWeight: 10 },
              { key: "salesHistoryVsTag", displayValue: "$45,000 yearling", tier: "neutral", score: 6, maxWeight: 10 },
            ],
          },
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto("/h/horse-score-1");
  await expect(page.getByRole("heading", { name: "Lucky Heiress" })).toBeVisible();
  const card = page.getByRole("region", { name: "Stayblz Score for Lucky Heiress" });
  await expect(card).toContainText("Stayblz Score");
  await expect(card).toContainText("78 / 100");
  await expect(card).toContainText("Strong");
  await expect(card).toContainText("Data Confidence · Medium");
  await expect(card).toContainText("6 of 7 factors on file");
  await expect(card).toContainText("Fillies & Mares");
  await page.getByRole("button", { name: "Show factor breakdown" }).click();
  await expect(card).toContainText("Not on file (neutral)");
  await expect(card).toContainText("Earnings/start vs tag");
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
  }
});
