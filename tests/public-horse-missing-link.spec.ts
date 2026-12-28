import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";

async function mockGuest(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ status: 401, json: { error: "Sign in" } });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("a missing public horse page offers a way back", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mockGuest(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/h/nonexistent-qa-test");
  await expect(page.getByRole("heading", { name: "This horse isn't available to preview" })).toBeVisible();
  const back = page.getByRole("link", { name: "Back to Stayblz" });
  await expect(back).toBeVisible();
  await expect(back).toHaveAttribute("href", "/");
  await page.screenshot({ path: `${SHOTS}/public-horse-missing-link-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/public-horse-missing-link-390.png`, fullPage: true, animations: "disabled" });
  await back.click();
  await expect(page).toHaveURL(/\/$/);
});
