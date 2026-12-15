import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

// The catalog sheet is white paper in both themes. The cards under it are glass, so their text must follow the theme.
const anonymity = JSON.parse(readFileSync("tests/fixtures/anonymity-built.json", "utf8"));

for (const theme of ["dark", "light"] as const) {
  test(`the cards under a catalog sheet are readable in the ${theme} theme`, async ({ page }) => {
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
    await page.locator(".sc-key summary").click();
    const brightness = (selector: string) =>
      page.locator(selector).first().evaluate((element) => {
        const [r, g, b] = (getComputedStyle(element).color.match(/[\d.]+/g) ?? []).map(Number);
        return (r + g + b) / 3;
      });
    for (const selector of [".sc-built-sales h2", ".sc-legend-sample", ".sc-legend-label"]) {
      await expect(page.locator(selector).first()).toBeVisible();
      if (theme === "dark") expect(await brightness(selector), selector).toBeGreaterThan(150);
      else expect(await brightness(selector), selector).toBeLessThan(110);
    }
    expect(await brightness(".sc-built .sc-paper")).toBeLessThan(60);
  });
}
