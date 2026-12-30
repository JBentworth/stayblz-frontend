import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { GRP, fakeServer } from "./messenger-fixture";

const shots = "/opt/cursor/artifacts";

test("Jameson pill is hidden until Jameson is on, and there is no Grok pill", async ({ page }) => {
  const server = await fakeServer(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/messages/${GRP}`);
  await expect(page.locator(".mx-thread-name-text")).toHaveText("Saturday syndicate");
  await expect(page.locator(".mx-jameson-pill")).toHaveCount(0);
  await expect(page.getByText("Grok", { exact: true })).toHaveCount(0);

  await page.locator(".mx-head-btn.is-info").click();
  await page.getByRole("button", { name: "Customize chat" }).click();
  await page.getByRole("button", { name: "Turn Jameson on" }).click();
  await expect(page.locator(".mx-jameson-pill")).toHaveText("Jameson");
  await expect(page.locator(".mx-jameson-pill svg")).toHaveCount(1);
  expect(server.posts.some((p) => p.path.endsWith("/jameson") && p.body.enabled === true)).toBe(true);

  await page.getByRole("button", { name: "Turn Jameson off" }).click();
  await expect(page.locator(".mx-jameson-pill")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [390, 1280] as const) {
    test(`Jameson pill looks right in ${theme} at ${width}px`, async ({ page }) => {
      mkdirSync(shots, { recursive: true });
      await page.addInitScript((t) => localStorage.setItem("stayblz.theme", t), theme);
      const server = await fakeServer(page);
      server.threads[GRP].jamesonEnabled = true;
      await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
      await page.goto(`/messages/${GRP}`);
      const pill = page.locator(".mx-jameson-pill");
      await expect(pill).toBeVisible();
      await expect(pill).toContainText("Jameson");
      await expect(pill.locator("svg")).toHaveCount(1);
      await expect(page.getByText("Grok", { exact: true })).toHaveCount(0);
      const box = await pill.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(16);
      expect(box?.height ?? 99).toBeLessThanOrEqual(22);
      await page.locator(".mx-thread-head").screenshot({ path: `${shots}/jameson-pill-${theme}-${width}.png` });
    });
  }
}

test("admin can review captured feedback and post a confirmed Jameson update", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.addInitScript(() => localStorage.setItem("stayblz.token", "browser-test-token"));
  const item = {
    id: "f1111111-1111-4111-8111-111111111111",
    channelTitle: "Product Feedback",
    authorName: "Casey Customer",
    body: "Please add a darker barn calendar.",
    sentAt: new Date().toISOString(),
    messagePath: `/messages/${GRP}?m=m1`,
    status: "new",
    postedUpdateAt: null,
    postedUpdateBody: null,
  };
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (data: unknown, status = 200) => route.fulfill({ status, json: data });
    if (path === "/api/auth/me")
      return json({
        user: {
          id: "11111111-1111-4111-8111-111111111111",
          username: "ada@example.test",
          displayName: "Ada Admin",
          role: "admin",
          email: "ada@example.test",
        },
      });
    if (path === "/api/admin/jameson/feedback") return json({ items: [item] });
    if (path === "/api/admin/jameson/channels")
      return json({ channels: [{ conversationId: GRP, title: "Product Feedback", memberCount: 2, path: `/messages/${GRP}` }] });
    if (path === `/api/admin/jameson/feedback/${item.id}` && req.method() === "PATCH") {
      item.status = req.postDataJSON().status;
      return json({ item });
    }
    if (path === `/api/admin/jameson/feedback/${item.id}/post-update`) {
      item.postedUpdateAt = new Date().toISOString();
      item.postedUpdateBody = req.postDataJSON().body;
      return json({ item });
    }
    return json({});
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/admin/jameson");
  await expect(page.getByRole("heading", { name: "Jameson feedback" })).toBeVisible();
  await expect(page.getByText("Please add a darker barn calendar.")).toBeVisible();
  await page.getByLabel("Status").nth(1).selectOption("shipped");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Post update" }).click();
  await expect(page.getByText(/Posted /)).toBeVisible();
});
