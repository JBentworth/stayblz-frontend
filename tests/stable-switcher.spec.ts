import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Owner User",
  role: "member",
};
const home = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function stables(list: { id: string; name: string; role: string }[]) {
  return { stables: list };
}

test("the sidebar switches every stable the account belongs to and keeps the choice", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") {
      return json(stables([
        { id: home, name: "Supreme Q Racing", role: "owner" },
        { id: other, name: "North Barn", role: "member" },
      ]));
    }
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    return json({});
  });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  const side = page.getByRole("navigation", { name: "Main" }).first();
  await side.getByRole("button", { name: "Current stable, Supreme Q Racing" }).click();
  const list = page.getByRole("listbox", { name: "Stables" });
  await expect(list.getByRole("option", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(list.getByRole("option", { name: "North Barn" })).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/stable-switch-desktop.png" });
  await list.getByRole("option", { name: "North Barn" }).click();
  await expect(page.getByRole("heading", { name: "North Barn" })).toBeVisible();
  await expect(list).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: "North Barn" })).toBeVisible();
  const saved = await page.evaluate((id) => localStorage.getItem(`stayblz.stable.${id}`), member.id);
  expect(saved).toBe(other);

  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.getByRole("button", { name: "Current stable, North Barn" }).click();
  await expect(page.getByRole("option", { name: "Supreme Q Racing" })).toBeVisible();
  await page.getByRole("option", { name: "Supreme Q Racing" }).click();
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();

  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open menu" }).first().click();
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  await drawer.getByRole("button", { name: "Current stable, Supreme Q Racing" }).click();
  await page.getByRole("option", { name: "North Barn" }).click();
  await expect(page.getByRole("heading", { name: "North Barn" })).toBeVisible();
  await drawer.getByRole("button", { name: "Current stable, North Barn" }).click();
  await page.screenshot({ path: "/opt/cursor/artifacts/stable-switch-390.png" });
});

test("one stable shows a way to create or join instead of a picker", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json(stables([{ id: home, name: "Supreme Q Racing", role: "owner" }]));
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    return json({});
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace");
  await page.getByRole("button", { name: "Open menu" }).first().click();
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  await expect(drawer.getByText("Only one stable so far.")).toBeVisible();
  await expect(drawer.getByRole("link", { name: "Create or join a stable" })).toHaveAttribute("href", "/stables");
  await expect(drawer.getByRole("button", { name: /Current stable/ })).toHaveCount(0);
});
