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

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/inventory" && route.request().method() === "GET") return json({ items: [] });
    if (path === "/api/inventory" && route.request().method() === "POST") {
      return json({ item: { id: "new-horse", horseName: "Homebred", breed: "Thoroughbred", age: 0, sex: "", status: "Active", stable: "North Barn", ownership: "stable", valueUsd: 0, acquiredAt: "2026-12-24", saddlecloth: 0 } });
    }
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
}

test("Add horse starts with blank age and saddlecloth, a sex list, and Save off until a name is typed", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog.getByLabel("Age", { exact: true })).toHaveValue("");
  await expect(dialog.getByLabel("Saddlecloth", { exact: true })).toHaveValue("");
  await expect(dialog.getByRole("combobox", { name: "Sex" })).toHaveValue("Not recorded");
  await expect(dialog.getByRole("combobox", { name: "Sex" }).locator("option")).toHaveText([
    "Not recorded",
    "Colt",
    "Filly",
    "Mare",
    "Stallion",
    "Gelding",
    "Ridgling",
  ]);
  await expect(dialog.getByRole("button", { name: "Save horse" })).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/add-horse-defaults-1280.png`, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/add-horse-defaults-390.png`, animations: "disabled" });
  await dialog.getByLabel("Horse name", { exact: true }).fill("Homebred");
  await expect(dialog.getByRole("button", { name: "Save horse" })).toBeEnabled();
});
