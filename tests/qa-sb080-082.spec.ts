import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

function contrast(fg: string, bg: string) {
  const parse = (value: string) => {
    const hex = value.trim();
    if (hex.startsWith("#") && hex.length === 7) {
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 1];
    }
    const rgb = hex.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?/);
    if (!rgb) return [0, 0, 0, 1];
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] === undefined ? 1 : Number(rgb[4])];
  };
  const over = (front: number[], back: number[]) => {
    const a = front[3];
    return [
      Math.round(front[0] * a + back[0] * (1 - a)),
      Math.round(front[1] * a + back[1] * (1 - a)),
      Math.round(front[2] * a + back[2] * (1 - a)),
      1,
    ];
  };
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lumRgb = (rgb: number[]) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const page = [8, 23, 15, 1];
  const solidBg = over(parse(bg), page);
  const solidFg = over(parse(fg), solidBg);
  const a = lumRgb(solidFg);
  const b = lumRgb(solidBg);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

async function mockApp(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((mode) => {
    localStorage.setItem("stayblz.theme", mode);
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
    localStorage.setItem("stayblz.ai.orb-welcome", "1");
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => "default" });
  }, theme);
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { alertSettings: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: false, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: null, devices: 0 },
          categories: [],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      const from = url.searchParams.get("from") ?? "2027-01-01";
      return route.fulfill({ json: { from, to: url.searchParams.get("to") ?? from, partial: false, meetings: [] } });
    }
    if (path.startsWith("/api/stayblz-data/formfav")) return route.fulfill({ json: { records: [], nextOffset: null, total: 0, building: false } });
    if (path === "/api/ai/status" || path === "/api/assistant/status") return route.fulfill({ json: { available: true, complimentary: true } });
    return route.fulfill({ json: {} });
  });
}

test("signup explains an invalid email and a password mismatch", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("First name", { exact: true }).fill("Mia");
  await page.getByLabel("Last name", { exact: true }).fill("Archer");
  await page.getByLabel("Email address", { exact: true }).fill("bad-email");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByLabel("Confirm password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }).check();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  const email = page.getByLabel("Email address", { exact: true });
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAttribute("aria-describedby", "au-email-error");

  await email.fill("member@example.test");
  await page.getByLabel("Confirm password", { exact: true }).fill("DifferentPassword123");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  const confirm = page.getByLabel("Confirm password", { exact: true });
  await expect(page.getByRole("alert")).toHaveText("Passwords do not match.");
  await expect(confirm).toHaveAttribute("aria-invalid", "true");
  await expect(confirm).toHaveAttribute("aria-describedby", "au-confirm-error");
});

test("phone notification banner keeps dismiss inline", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  const note = page.getByRole("note", { name: "Turn on notifications" });
  await expect(note).toBeVisible({ timeout: 12_000 });
  const close = note.getByRole("button", { name: "Dismiss" });
  const setup = note.getByRole("button", { name: "Set up" });
  const closeBox = await close.boundingBox();
  const setupBox = await setup.boundingBox();
  expect(closeBox && setupBox).toBeTruthy();
  expect(Math.abs((closeBox!.y + closeBox!.height / 2) - (setupBox!.y + setupBox!.height / 2))).toBeLessThan(8);
});

test("phone Stayblz AI orb stays clear of the Harness filter", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("button", { name: "Greyhounds" })).toHaveCount(0);
  const harness = page.getByRole("button", { name: "Harness" });
  await expect(harness).toBeVisible({ timeout: 12_000 });
  const orb = page.locator(".ai-orb.ai-ask");
  await expect(orb).toBeVisible({ timeout: 12_000 });
  await harness.scrollIntoViewIfNeeded();
  const chip = await harness.boundingBox();
  const ball = await orb.boundingBox();
  expect(chip && ball).toBeTruthy();
  const overlapX = Math.min(chip!.x + chip!.width, ball!.x + ball!.width) - Math.max(chip!.x, ball!.x);
  const overlapY = Math.min(chip!.y + chip!.height, ball!.y + ball!.height) - Math.max(chip!.y, ball!.y);
  expect(overlapX <= 0 || overlapY <= 0).toBeTruthy();
});

test("dark stayblz-data search placeholder meets 4.5:1", async ({ page }) => {
  await mockApp(page, "dark");
  await page.goto("/stayblz-data");
  const input = page.getByPlaceholder("Search tracks, horses, jockeys, trainers...");
  await expect(input).toBeVisible({ timeout: 12_000 });
  const colors = await input.evaluate((node) => {
    const style = getComputedStyle(node, "::placeholder");
    const field = node.closest(".cm-search") ?? node;
    return {
      color: style.color,
      opacity: style.opacity,
      background: getComputedStyle(field).backgroundColor,
      page: getComputedStyle(document.querySelector(".gx-shell") ?? document.body).backgroundColor,
    };
  });
  expect(Number(colors.opacity)).toBeGreaterThanOrEqual(0.99);
  expect(contrast(colors.color, colors.background), `${colors.color} on ${colors.background} / ${colors.page}`).toBeGreaterThanOrEqual(4.5);
});
