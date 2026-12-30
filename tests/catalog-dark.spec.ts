import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const anonymity = JSON.parse(readFileSync("tests/fixtures/anonymity-built.json", "utf8"));

for (const theme of ["dark", "light"] as const) {
  test(`catalog facts stay readable in the ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((name) => localStorage.setItem("stayblz.theme", name), theme);
    await page.route("**/api/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/me" || path === "/api/auth/session")
        return route.fulfill({ json: { user: { id: "11111111-1111-4111-8111-111111111111", username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
      if (path === "/api/features") return route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true, catalogPaywall: false } });
      if (path === "/api/catalog/built") return route.fulfill({ json: { built: anonymity } });
      return route.fulfill({ json: {} });
    });
    await page.goto("/auction/catalog/built?name=Anonymity&sire=Tapit&dam=Stormy+Sunday&year=2014");
    await expect(page.getByRole("heading", { name: "Anonymity" })).toBeVisible();
    const brightness = await page.locator(".sc-facts h1").evaluate((element) => {
      const [r, g, b] = (getComputedStyle(element).color.match(/[\d.]+/g) ?? []).map(Number);
      return (r + g + b) / 3;
    });
    if (theme === "dark") expect(brightness).toBeGreaterThan(150);
    else expect(brightness).toBeLessThan(110);
  });
}
