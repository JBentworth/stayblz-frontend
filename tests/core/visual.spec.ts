import { expect, test } from "@playwright/test";
import { mockBarnOffice, mockHorseFollow, mockRacing, HORSE_SHARE } from "./fixtures";

async function settle(page: import("@playwright/test").Page) {
  await page.addStyleTag({
    content: "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }",
  });
}

for (const vp of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`race modal visual at ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await mockRacing(page);
    await page.goto("/stayblz-data");
    await page.getByRole("button", { name: /Santa Anita Park/ }).first().click();
    await page.getByRole("button", { name: /R1 Santa Anita Maiden/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Santa Anita Maiden" })).toBeVisible();
    await settle(page);
    await expect(dialog).toHaveScreenshot(`race-modal-${vp.width}.png`, {
      mask: [page.locator(".gx-clock")],
    });
  });

  test(`horse page visual at ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await mockHorseFollow(page);
    await page.goto(`/h/${encodeURIComponent(HORSE_SHARE)}`);
    await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot(`horse-page-${vp.width}.png`, {
      mask: [page.locator(".gx-clock")],
    });
  });

  test(`Barn Office invoice list visual at ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await mockBarnOffice(page);
    await page.goto("/workspace/billing/invoices");
    await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
    await expect(page.getByText("Chris Mitchel").first()).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot(`barn-invoices-${vp.width}.png`, {
      mask: [page.locator(".gx-clock")],
    });
  });
}
