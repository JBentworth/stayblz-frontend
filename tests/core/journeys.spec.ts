import { expect, test } from "@playwright/test";
import { HORSE_SHARE, PAY_TOKEN, RUNNER_NAMES, mockBarnOffice, mockHorseFollow, mockPayPage, mockRacing } from "./fixtures";

async function openRace(page: import("@playwright/test").Page) {
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Santa Anita Park/ }).first().click();
  await page.getByRole("button", { name: /R1 Santa Anita Maiden/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Santa Anita Maiden" })).toBeVisible();
  return dialog;
}

for (const vp of [
  { width: 1440, height: 900, phone: false },
  { width: 390, height: 844, phone: true },
]) {
  test(`open race and scroll to the last runner at ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await mockRacing(page);
    const dialog = await openRace(page);
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        if (!box) return false;
        return box.x >= -1 && box.y >= -1 && box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1;
      })
      .toBe(true);

    const last = dialog.getByRole("row", { name: new RegExp(RUNNER_NAMES.at(-1)!) });
    const body = dialog.locator(".sd-modal-body");
    for (let i = 0; i < 10; i++) {
      if (await last.isVisible()) {
        const lastBox = await last.boundingBox();
        if (lastBox && lastBox.y >= 0 && lastBox.y + lastBox.height <= vp.height + 2) break;
      }
      const sheet = await body.boundingBox();
      expect(sheet).toBeTruthy();
      if (vp.phone) {
        const session = await page.context().newCDPSession(page);
        await session.send("Input.synthesizeScrollGesture", {
          x: sheet!.x + sheet!.width / 2,
          y: sheet!.y + sheet!.height * 0.7,
          yDistance: -800,
          gestureSourceType: "touch",
        });
      } else {
        await page.mouse.move(sheet!.x + sheet!.width / 2, sheet!.y + sheet!.height * 0.7);
        await page.mouse.wheel(0, 800);
      }
    }
    await expect(last).toBeVisible();
  });
}

test("view the public horse page", async ({ page }) => {
  await mockHorseFollow(page);
  await page.goto(`/h/${encodeURIComponent(HORSE_SHARE)}`);
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
});

test("follow a horse shows the Following label", async ({ page }) => {
  await mockHorseFollow(page);
  await page.goto(`/h/${encodeURIComponent(HORSE_SHARE)}`);
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
  const follow = page.locator(".ph-actions").getByRole("button", { name: "Follow", exact: true });
  await expect(follow).toBeVisible();
  await follow.click();
  await expect(page.locator(".ph-actions").getByRole("button", { name: "Following", exact: true })).toBeVisible();
});

test("Barn Office invoice list renders", async ({ page }) => {
  await mockBarnOffice(page);
  await page.goto("/workspace/billing/invoices");
  await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
  await expect(page.getByText("Chris Mitchel").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "New invoice" })).toBeVisible();
});

test("create invoice form validates without sending", async ({ page }) => {
  await mockBarnOffice(page);
  await page.goto("/workspace/billing/invoices/new");
  await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("alert")).toHaveText("Choose who the invoice is for.");
  await expect(page.getByRole("heading", { name: "New invoice", level: 1 })).toBeVisible();
});

test("pay page renders amount and card fee line", async ({ page }) => {
  await mockPayPage(page);
  await page.goto(`/pay/${PAY_TOKEN}`);
  const box = page.getByRole("complementary", { name: "Payment" });
  await expect(box.getByRole("button", { name: /^Pay \$/ })).toBeVisible();
  await expect(page.getByText("$1,432.50").first()).toBeVisible();
  await box.getByRole("radio", { name: "Card" }).click();
  await box.getByLabel("Card number").fill("4242 4242 4242 4242");
  await box.getByLabel("Expiry").fill("12/34");
  await box.getByLabel("Security code").fill("123");
  await box.getByLabel("Name on the card").fill("Joe Jones");
  await expect(box.locator(".bl-order-summary").getByText("Processing fee", { exact: true })).toBeVisible();
  await expect(box.locator(".bl-order-summary").getByText("$44.89", { exact: true })).toBeVisible();
});
