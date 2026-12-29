import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const shots = "/opt/cursor/artifacts";

for (const width of [390, 1440]) {
  for (const mode of ["test", "live"] as const) {
    test(`${mode} invoice label at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(`/tests/invoice-mode.html?mode=${mode}`);
      const sheet = page.locator(".bl-invoice");
      if (mode === "test") {
        await expect(sheet.getByText("Test", { exact: true })).toBeVisible();
        await expect(sheet.getByText("No real money moved")).toBeVisible();
      } else {
        await expect(sheet.getByText("Live", { exact: true })).toHaveCount(0);
        await expect(sheet.getByText("Test", { exact: true })).toHaveCount(0);
        await expect(sheet.getByText("No real money moved")).toHaveCount(0);
      }
      await mkdir(shots, { recursive: true });
      await sheet.screenshot({ path: `${shots}/invoice-${mode}-${width}.png` });
    });
  }
}
