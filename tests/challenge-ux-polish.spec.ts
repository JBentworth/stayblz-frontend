import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const STABLE = "22222222-2222-4222-8222-222222222222";
/** The mock nomination catalog adds its own horses to the picker, so counts are relative. */
const CATALOG_HORSES = 4;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const member = { id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a", username: "member", displayName: "Racing Member", role: "member" };

const SIRES = ["First Moonflash", "Apollitical Jess", "Dash Ta Fame"];

function barnHorse(index: number) {
  const n = String(index + 1).padStart(2, "0");
  return {
    id: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa${n}`,
    name: index === 4 ? "Corona Cartel Queen" : `Barn Horse ${n}`,
    sex: index % 2 ? "colt" : "filly",
    sire: SIRES[index % SIRES.length],
    dam: "Jess Sass Me",
    foaledYear: 2023 + (index % 3),
    breed: index % 3 === 2 ? "Thoroughbred" : "Quarter Horse",
  };
}

type Options = { horses?: number; stables?: boolean; inventoryStatus?: number };

async function signIn(page: Page, options: Options = {}) {
  const calls = { inventory: [] as Array<string>, forbidden: 0 };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/workspaces") {
      return route.fulfill({
        json: { stables: options.stables ? [{ id: STABLE, name: "Racing Barn", role: "owner" }] : [] },
      });
    }
    if (path === "/api/community/me") {
      return route.fulfill({ json: { person: { id: ME, name: "Racing Member" }, settings: {} } });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      const horses = Array.from({ length: options.horses ?? 3 }, (_, index) => barnHorse(index));
      return route.fulfill({ json: { horses, restricted: false } });
    }
    if (path === "/api/inventory") {
      const stable = request.headers()["x-stayblz-stable"] ?? "";
      calls.inventory.push(stable);
      if (!stable) {
        calls.forbidden += 1;
        return route.fulfill({ status: 403, json: { error: "Choose a stable you belong to.", code: "stable_required" } });
      }
      return route.fulfill({ json: { items: [] } });
    }
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
  return calls;
}

test("/challenge opens on All Divisions and still filters by a single division", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "All Divisions" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "2YO Colts & Geldings" })).toHaveAttribute("aria-selected", "false");
  await page.getByRole("tab", { name: "2YO Fillies" }).click();
  await expect(page.getByRole("tab", { name: "2YO Fillies" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "All Divisions" }).click();
  await expect(page.getByRole("tab", { name: "All Divisions" })).toHaveAttribute("aria-selected", "true");
});

test("/challenge shows the Founding 50 renewal sentence in only one card", async ({ page }) => {
  await signIn(page);
  await page.goto("/challenge");
  await expect(page.getByText("Founding 50 Wave", { exact: true })).toBeVisible();
  await expect(page.getByText(/first 50 slots lock the renewal rate/)).toHaveCount(1);
  await expect(page.getByText(/stallions? enrolled · enrollment stays open/).first()).toBeVisible();
});

test("Nominate picker hides raw ids and skips barn inventory when no stable is selected", async ({ page }) => {
  const calls = await signIn(page, { horses: 12, stables: false });
  const responses403: string[] = [];
  page.on("response", (response) => {
    if (response.status() === 403) responses403.push(response.url());
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/nominate?role=offspring");
  const picker = page.locator(".sq-horse-picks");
  await expect(picker.getByRole("heading", { name: "Pick from My Horses" })).toBeVisible();
  await expect(picker.locator(".sq-horse-pick")).toHaveCount(12 + CATALOG_HORSES);
  await expect(picker).not.toContainText(UUID);
  await expect(picker.locator(".sq-horse-pick").first()).toContainText("Foaled 202");

  const card = picker.getByRole("button", { name: /^Corona Cartel Queen/ });
  await card.click();
  const selected = page.getByText(/^Selected Corona Cartel Queen/);
  await expect(selected).toBeVisible();
  await expect(selected).not.toContainText(UUID);

  await page.waitForTimeout(500);
  expect(calls.inventory).toEqual([]);
  expect(calls.forbidden).toBe(0);
  expect(responses403.filter((url) => url.includes("/api/inventory"))).toEqual([]);
});

test("Nominate picker searches a long horse list and keeps small lists uncluttered", async ({ page }) => {
  await signIn(page, { horses: 12, stables: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge/nominate?role=offspring");
  const picker = page.locator(".sq-horse-picks");
  const search = picker.getByRole("searchbox", { name: "Search your horses" });
  await expect(search).toBeVisible();
  const total = 12 + CATALOG_HORSES;
  await expect(picker.locator(".sq-horse-pick")).toHaveCount(total);
  await search.fill("barn horse 06");
  await expect(picker.locator(".sq-horse-pick")).toHaveCount(1);
  await expect(picker.getByRole("button", { name: /^Barn Horse 06/ })).toBeVisible();
  await expect(picker.getByText(`Showing 1 of ${total} horses`)).toBeVisible();
  await search.fill("dash ta fame");
  await expect(picker.locator(".sq-horse-pick")).toHaveCount(5); // 4 barn horses by sire + catalog Jess A Cartel by dam
  await search.fill("zzzz no match");
  await expect(picker.locator(".sq-horse-pick")).toHaveCount(0);
  await expect(picker.getByText(/No horses match/)).toBeVisible();
  await picker.getByRole("button", { name: "Clear" }).click();
  await expect(picker.locator(".sq-horse-pick")).toHaveCount(total);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Nominate picker with a few horses shows no search box", async ({ page }) => {
  await signIn(page, { horses: 3, stables: false });
  await page.goto("/challenge/nominate?role=offspring");
  const picker = page.locator(".sq-horse-picks");
  await expect(picker.locator(".sq-horse-pick")).toHaveCount(3 + CATALOG_HORSES);
  await expect(picker.getByRole("searchbox", { name: "Search your horses" })).toHaveCount(0);
});

test("Nominate picker reads barn inventory with the stable header when a stable exists", async ({ page }) => {
  const calls = await signIn(page, { horses: 3, stables: true });
  await page.goto("/challenge/nominate?role=offspring");
  await expect(page.locator(".sq-horse-picks .sq-horse-pick")).toHaveCount(3 + CATALOG_HORSES);
  await expect.poll(() => calls.inventory.length).toBeGreaterThan(0);
  expect(calls.inventory.every((stable) => stable === STABLE)).toBe(true);
  expect(calls.forbidden).toBe(0);
});
