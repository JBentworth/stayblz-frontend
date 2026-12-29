import { expect, test } from "@playwright/test";
import { fakeServer } from "./messenger-fixture";

// The phone Menu used to slide in with translateY and finish below the screen.
test("the phone menu opens inside the screen", async ({ page }) => {
  await fakeServer(page);
  for (const [width, height] of [[390, 844], [440, 956], [768, 1024]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/messages");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const menu = page.getByRole("dialog", { name: "Navigation" });
    await expect(menu.getByRole("heading", { name: "Menu" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Marketplace" })).toBeVisible();
    await expect(menu.getByRole("button", { name: "Log out" })).toBeVisible();
    const fit = await page.evaluate(() => {
      const dialog = document.querySelector(".modal.modal-drawer");
      const link = Array.from(document.querySelectorAll(".modal-drawer a")).find((a) => a.textContent?.includes("Marketplace"));
      if (!(dialog instanceof HTMLElement) || !(link instanceof HTMLElement)) return null;
      const d = dialog.getBoundingClientRect();
      const l = link.getBoundingClientRect();
      const hit = document.elementFromPoint(l.left + 40, l.top + l.height / 2);
      return {
        top: d.top,
        bottom: d.bottom,
        linkTop: l.top,
        linkBottom: l.bottom,
        hit: hit === link || link.contains(hit),
        transform: getComputedStyle(dialog).transform,
      };
    });
    expect(fit, `${width}`).toBeTruthy();
    expect(fit!.top, `${width} top`).toBeGreaterThanOrEqual(-1);
    expect(fit!.top, `${width} top`).toBeLessThanOrEqual(1);
    expect(fit!.bottom, `${width} bottom`).toBeGreaterThanOrEqual(height - 1);
    expect(fit!.bottom, `${width} bottom`).toBeLessThanOrEqual(height + 1);
    expect(fit!.linkTop, `${width} link`).toBeGreaterThanOrEqual(0);
    expect(fit!.linkBottom, `${width} link`).toBeLessThanOrEqual(height);
    expect(fit!.hit, `${width} link is tappable`).toBe(true);
    expect(fit!.transform).toBe("none");
    await menu.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(menu.getByRole("button", { name: "Log out" })).toBeInViewport();
    await page.keyboard.press("Escape");
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/messages");
  const sidebar = page.getByRole("complementary", { name: "Workspace navigation" });
  await expect(sidebar.getByRole("link", { name: "Marketplace" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveCount(0);
});
