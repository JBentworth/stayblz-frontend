import { mkdirSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { GRP, chat, fakeServer, msg } from "./messenger-fixture";

const artifacts = "/opt/cursor/artifacts";

async function openGroup(page: Page, theme: "light" | "dark", width: number) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  const server = await fakeServer(page);
  server.threads[GRP] = chat(GRP, "Product Feedback", [msg("Bo Burke", "The invoice list is hard to scan.", false, 12)], {
    kind: "group",
    participants: ["Bo Burke", "Cy Cole"],
    direct: null,
    members: [
      { id: "11111111-1111-4111-8111-111111111111", name: "Rae Rider", me: true, pending: false, admin: true },
      { id: "bo", name: "Bo Burke", me: false, pending: false },
      { id: "cy", name: "Cy Cole", me: false, pending: false },
    ],
    jameson: { enabled: true, canToggle: true, available: true },
  });
  await page.goto(`/messages/${GRP}`);
  await expect(page.locator(".mx-thread-name")).toHaveText("Product Feedback", { timeout: 45_000 });
  await expect(page.locator(".mx-jameson-pill")).toHaveText("Jameson");
  return server;
}

for (const theme of ["light", "dark"] as const) {
  for (const width of [390, 1280] as const) {
    test(`Jameson pill in ${theme} at ${width}px`, async ({ page }) => {
      test.setTimeout(60_000);
      await openGroup(page, theme, width);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      mkdirSync(artifacts, { recursive: true });
      await page.screenshot({
        path: `${artifacts}/jameson-pill-${theme}-${width}.png`,
      });
    });
  }
}

test("group creator can turn Jameson on and off from chat info", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const server = await fakeServer(page);
  server.threads[GRP] = chat(GRP, "Saturday syndicate", [msg("Bo Burke", "Who's driving?", false, 90)], {
    kind: "group",
    participants: ["Bo Burke", "Cy Cole"],
    direct: null,
    members: [
      { id: "11111111-1111-4111-8111-111111111111", name: "Rae Rider", me: true, pending: false, admin: true },
      { id: "bo", name: "Bo Burke", me: false, pending: false },
    ],
    jameson: { enabled: false, canToggle: true, available: true },
  });
  await page.goto(`/messages/${GRP}`);
  await expect(page.locator(".mx-thread-name")).toHaveText("Saturday syndicate", { timeout: 45_000 });
  await expect(page.locator(".mx-jameson-pill")).toHaveCount(0);
  await page.locator(".mx-head-btn.is-info").click();
  await page.getByRole("button", { name: "Customize chat" }).click();
  await page.getByRole("button", { name: "Turn Jameson on" }).click();
  await expect(page.locator(".mx-jameson-pill")).toHaveText("Jameson");
  expect(server.posts.some((p) => p.path.endsWith("/jameson") && p.body.enabled === true)).toBe(true);
  await page.getByRole("button", { name: "Turn Jameson off" }).click();
  await expect(page.locator(".mx-jameson-pill")).toHaveCount(0);
});
