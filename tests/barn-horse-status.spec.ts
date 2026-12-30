import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

const broodmare = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  horseName: "Bakers Kalt",
  breed: "Thoroughbred",
  sex: "Mare",
  age: 8,
  status: "Broodmare",
  stable: "Supreme Q Racing",
  ownership: "client",
  clientName: "Example Owner",
  valueUsd: 0,
  acquiredAt: "2026-12-29",
  saddlecloth: 0,
  silksColor: "#365b43",
  coatColor: "#704a32",
  maneColor: "#2f261e",
  blaze: false,
  photoVersion: null,
};

const active = {
  ...broodmare,
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  horseName: "Track Colt",
  sex: "Colt",
  age: 3,
  status: "Active",
  ownership: "stable",
  clientName: "",
};

async function mock(page: Page, cards: boolean, theme: "light" | "dark" = "light") {
  const saved: Record<string, unknown>[] = [];
  await page.addInitScript((nextTheme) => localStorage.setItem("stayblz.theme", nextTheme), theme);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json(cards ? { stableInventoryCards: true } : {});
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/inventory" && method === "GET") return json({ items: [broodmare, active] });
    if (path === "/api/inventory" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      saved.push(body);
      return json({ item: { ...broodmare, ...body, id: "ffffffff-ffff-4fff-8fff-ffffffffffff" } }, 201);
    }
    if (path === `/api/inventory/${broodmare.id}` && method === "GET") {
      return json({ item: broodmare, linked: null, tracking: null });
    }
    if (path === `/api/inventory/${broodmare.id}` && method === "PATCH") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      saved.push(body);
      return json({ item: { ...broodmare, ...body } });
    }
    if (path === "/api/horses") {
      return json({
        horses: [{ id: active.id, name: active.horseName, breed: "Thoroughbred", age: 3, status: "Resting", condition: 70, trainer: "", jockey: "", form: "", lastWorkout: "", nextRace: null, location: "Track", saddlecloth: 1, silksColor: "#365b43", coatColor: "#704a32", maneColor: "#2f261e", blaze: false }],
      });
    }
    if (path === `/api/horses/${active.id}` && method === "PATCH") return json({ horse: { id: active.id } });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
  return saved;
}

test("Add a horse can reuse a barn status or save a new one", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  const saved = await mock(page, false);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/inventory");
  await expect(page.getByText("Broodmare")).toBeVisible();
  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  const status = dialog.getByRole("combobox", { name: "Status" });
  await expect(status.locator("option")).toHaveText([
    "Active",
    "In training",
    "Resting",
    "Breeding",
    "For sale",
    "Retired",
    "Broodmare",
    "Add a status…",
  ]);
  await status.selectOption("Add a status…");
  await dialog.getByLabel("New status").fill("  pasture  rest  ");
  await dialog.getByRole("button", { name: "Use status" }).click();
  await expect(dialog.getByRole("combobox", { name: "Status" })).toHaveValue("pasture rest");
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-add-1280-light.png`, animations: "disabled" });

  await dialog.getByRole("combobox", { name: "Status" }).selectOption("Add a status…");
  await dialog.getByLabel("New status").fill("broodmare");
  await dialog.getByRole("button", { name: "Use status" }).click();
  await expect(dialog.getByRole("combobox", { name: "Status" })).toHaveValue("Broodmare");

  await dialog.getByRole("combobox", { name: "Status" }).selectOption("Breeding");
  await expect(dialog.getByRole("combobox", { name: "Status" })).toHaveValue("Breeding");
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-breeding-1280-light.png`, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-breeding-390-light.png`, animations: "disabled" });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-breeding-320-light.png`, animations: "disabled" });
  await dialog.getByLabel("Horse name", { exact: true }).fill("New Mare");
  await dialog.getByRole("button", { name: "Save horse" }).click();
  await expect(dialog).toHaveCount(0);
  expect(saved[0]?.status).toBe("Breeding");
});

test("Add a horse Status list includes Breeding in dark mode", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page, false, "dark");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog.getByRole("combobox", { name: "Status" }).locator("option", { hasText: "Breeding" })).toHaveCount(1);
  await dialog.getByRole("combobox", { name: "Status" }).selectOption("Breeding");
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-breeding-1440-dark.png`, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-breeding-390-dark.png`, animations: "disabled" });
});

test("editing a horse keeps a stored custom status", async ({ page }) => {
  const saved = await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inventory");
  await expect(page.getByRole("heading", { name: "Bakers Kalt" })).toBeVisible();
  await expect(page.getByText("Broodmare").first()).toBeVisible();
  await page.getByRole("group", { name: "Filter horses" }).getByRole("button", { name: "Broodmare" }).click();
  await expect(page.getByRole("heading", { name: "Bakers Kalt" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Track Colt" })).toHaveCount(0);
  await expect(page.getByText("1 of 2 records")).toBeVisible();
  await page.getByRole("heading", { name: "Bakers Kalt" }).evaluate((node) => node.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-filter-390-light.png`, animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-filter-1440-light.png`, animations: "disabled" });

  await page.getByRole("button", { name: "Edit Bakers Kalt" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit horse" });
  await expect(dialog.getByRole("combobox", { name: "Status" })).toHaveValue("Broodmare");
  await dialog.getByRole("combobox", { name: "Status" }).selectOption("Add a status…");
  await dialog.getByLabel("New status").fill("x".repeat(50));
  await expect(dialog.getByLabel("New status")).toHaveValue("x".repeat(40));
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.getByLabel("New status").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/barn-horse-status-edit-390-light.png`, animations: "disabled" });
  await dialog.getByRole("button", { name: "Listed statuses" }).click();
  await expect(dialog.getByRole("combobox", { name: "Status" })).toHaveValue("Broodmare");
  await dialog.getByRole("button", { name: "Save horse" }).click();
  await expect.poll(() => saved.at(-1)?.status).toBe("Broodmare");
});

test("tracking status list stays the restricted set", async ({ page }) => {
  await mock(page, false);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/tracker");
  await page.getByRole("button", { name: "Update Track Colt" }).click();
  const dialog = page.getByRole("dialog", { name: "Update horse tracking" });
  await expect(dialog.getByRole("combobox", { name: "Status" }).locator("option")).toHaveText([
    "Race ready",
    "In training",
    "Recovering",
    "Entered",
    "Resting",
  ]);
  await expect(dialog.getByRole("option", { name: "Add a status…" })).toHaveCount(0);
});
