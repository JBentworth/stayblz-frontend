import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(
  page: Page,
  mock?: { empty?: boolean; emptyDivision?: string; delayMs?: number; split?: string },
) {
  await page.addInitScript(
    ({ empty, emptyDivision, delayMs, split }) => {
      localStorage.setItem("stayblz.theme", "light");
      if (empty) localStorage.setItem("stayblz.challenge.mockEmptySeason", "1");
      if (emptyDivision) localStorage.setItem("stayblz.challenge.mockEmptyDivision", emptyDivision);
      if (delayMs) localStorage.setItem("stayblz.challenge.mockDelayMs", String(delayMs));
      if (split) localStorage.setItem("stayblz.challenge.mockPoolSplit", split);
    },
    {
      empty: Boolean(mock?.empty),
      emptyDivision: mock?.emptyDivision ?? "",
      delayMs: mock?.delayMs ?? 0,
      split: mock?.split ?? "",
    },
  );
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

test("challenge loading skeleton does not flash a hardcoded pool split", async ({ page }) => {
  await signIn(page, { delayMs: 700, split: "70/30" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.locator(".sq-split-skeleton")).toBeVisible();
  await expect(page.getByText("80% Bonus Pool · 20% Admin Reserve")).toHaveCount(0);
  await expect(page.getByText("70% Bonus Pool · 30% Admin Reserve")).toHaveCount(0);
  await expect(page.getByText("70% Bonus Pool · 30% Admin Reserve")).toBeVisible();
  await expect(page.locator(".sq-split-skeleton")).toHaveCount(0);
});

test("empty leaderboard filter shows a nominate card", async ({ page }) => {
  await signIn(page, { emptyDivision: "2YO_F" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge?division=2YO_F");
  const empty = page.getByRole("region", { name: "No horses on the board" });
  await expect(empty).toBeVisible();
  await expect(empty).toContainText("No horses are on the board for this filter yet");
  await expect(empty.getByRole("link", { name: "Nominate a Horse" })).toHaveAttribute("href", "/challenge/nominate");
  await expect(empty.getByRole("link", { name: "Enroll a Stallion" })).toHaveAttribute("href", "/challenge/nominate?role=stallion");
  await empty.getByRole("link", { name: "Nominate a Horse" }).click();
  await expect(page).toHaveURL(/\/challenge\/nominate/);
});

test("Founding 50 counters say the stallion book is uncapped", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByText("42 / 50 Founding Slots · Uncapped").first()).toBeVisible();
  await expect(page.getByText("Founding 50: 42 / 50 claimed (uncapped total)").first()).toBeVisible();
  await expect(page.getByText("42 / 50", { exact: true })).toHaveCount(0);
  await page.goto("/challenge/nominate");
  await expect(page.getByText("Founding 50: 42 / 50 claimed (uncapped total)")).toBeVisible();
  await expect(page.getByText("42 / 50 Founding Slots · Uncapped")).toBeVisible();
});
