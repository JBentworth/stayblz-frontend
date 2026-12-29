import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";

test("slow panels offer retry, My account matches the jump nav, and the v0.38 note does not say Quarter Horse catalogs are on", async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { nominationsCalendar: true, catalogLookup: true, catalogAnyHorse: true, qhCatalogs: false, workoutVideos: true, filingWizard: true } });
    }
    if (path === "/api/nominations/my-schedule") return new Promise(() => undefined);
    if (path === "/api/my-racing/summary") return route.fulfill({ status: 503, json: { error: "Your account summary is busy." } });
    if (path === "/api/my-racing/race-watch") return route.fulfill({ status: 503, json: { error: "Your horses are busy." } });
    if (path === "/api/updates") {
      return route.fulfill({
        json: {
          pinned: [],
          hasMore: false,
          signedIn: true,
          updates: [{
            id: "u1",
            slug: "quarter-horse-sale-catalogs-and-corrected-keeneland-pages",
            title: "Quarter Horse sale catalogs, and corrected Keeneland pages",
            summary: "You can now look up Quarter Horses in sale catalogs, and Keeneland pages that showed the wrong dam are corrected.",
            version: "0.38",
            kind: "update",
            status: "published",
            audience: "public",
            pinned: true,
            popup: false,
            publishedAt: "2026-12-16T00:00:00.000Z",
            updatedAt: "2026-12-16T00:00:00.000Z",
            readMinutes: 2,
            authorLabel: "Stayblz",
            hasBody: false,
            items: [
              { tag: "new", text: "Quarter Horse sale catalogs: look up a horse by name, sire or dam from the Heritage Place, Ruidoso, New Mexico and Los Alamitos sales (about 1,700 horses), and open its catalog page." },
              { tag: "improved", text: "If a Thoroughbred and a Quarter Horse share a name, you now see both." },
            ],
          }],
        },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: "2026-12-01T00:00:00.000Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    return route.fulfill({ json: {} });
  });

  await page.goto("/dashboard");
  const deadlines = page.locator(".nom-upcoming");
  await expect(deadlines.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 20_000 });
  await expect(deadlines.getByText("This is taking too long to load.")).toBeVisible();
  const account = page.locator("#my-racing");
  const accountJump = page.locator('.gd-jumps a[href="#my-racing"] .gd-jump-num');
  await expect(accountJump).toBeVisible();
  const accountNumber = (await accountJump.textContent())?.trim() ?? "";
  expect(accountNumber).toMatch(/^\d{2}$/);
  await expect(account.locator(".gd-num")).toHaveText(accountNumber, { timeout: 15_000 });
  const stakesJump = page.locator('.gd-jumps a[href="#stakes"] .gd-jump-num');
  await expect(stakesJump).toBeVisible();
  await expect(page.locator("#stakes").locator(".gd-num")).toHaveText((await stakesJump.textContent())?.trim() ?? "");
  await expect(account.getByText("—")).toHaveCount(0);
  await expect(account.getByRole("button", { name: "Try again" })).toBeVisible();

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
    const retry = deadlines.getByRole("button", { name: "Try again" });
    await retry.scrollIntoViewIfNeeded();
    const box = await retry.boundingBox();
    expect(Math.round(box?.height ?? 0), `retry ${width}`).toBeGreaterThanOrEqual(44);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow ${width}`).toBeLessThanOrEqual(1);
  }

  await page.goto("/updates");
  await expect(page.getByRole("link", { name: /Quarter Horse catalog pages are not on yet/ })).toBeVisible();
  await expect(page.getByText("Quarter Horse catalog pages are not turned on yet. Thoroughbred catalog pages are available")).toBeVisible();
  await expect(page.getByText("you now see both")).toHaveCount(0);
  await expect(page.getByText("You can now look up Quarter Horses in sale catalogs")).toHaveCount(0);
});
