import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";

async function guest(page: Page, handle: (path: string) => unknown) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    }
    const body = handle(path);
    if (body && typeof body === "object" && "status" in (body as { status?: number })) {
      const reply = body as { status: number; json: unknown };
      return route.fulfill({ status: reply.status, json: reply.json });
    }
    return route.fulfill({ json: body ?? {} });
  });
}

test("an invalid client invite token shows the expired-link state", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await guest(page, (path) => {
    if (path === "/api/public/client-invites/test-invalid-token-qa") {
      return { barnName: null, clientFirstName: null, valid: false, alreadyAccepted: false };
    }
    return {};
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/invite/client/test-invalid-token-qa");
  await expect(page.getByRole("heading", { name: "This invite link isn't valid or has expired" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign up" })).toHaveCount(0);
  await expect(page.getByText("A barn invited you to Stayblz")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/client-invite-invalid-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/client-invite-invalid-390.png`, fullPage: true, animations: "disabled" });
});

test("a missing client invite route still lets the person join", async ({ page }) => {
  await guest(page, (path) => {
    if (path.startsWith("/api/public/client-invites/")) return { status: 501, json: { error: "Not deployed", code: "route_not_found" } };
    return {};
  });
  await page.goto("/invite/client/barnclientinvite01");
  await expect(page.getByRole("heading", { name: "Join Stayblz" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign up" })).toBeVisible();
});
