import { expect, test } from "@playwright/test";

for (const width of [390, 768, 1440]) {
  test(`hip analysis panel stays compact at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/tests/hip-analysis-panel.html");
    await expect(page.getByRole("heading", { name: "Hip analysis" })).toBeVisible();
    await expect(page.getByText("Unraced (2026 foal).")).toBeVisible();
    await expect(page.getByText("$25,000")).toBeVisible();
    await expect(page.getByText("Sale horse 1")).toBeVisible();
    await expect(page.getByText("Sale horse 6")).toHaveCount(0);
    await page.getByRole("button", { name: "Show all" }).click();
    await expect(page.getByText("Sale horse 6")).toBeVisible();
    await expect(page.getByText("Fifth stays off.")).toHaveCount(0);
    if (width < 768) {
      await expect(page.locator(".lc-hip-ai-relation").first()).toBeHidden();
    } else {
      await expect(page.locator(".lc-hip-ai-relation").first()).toBeVisible();
    }
  });
}
