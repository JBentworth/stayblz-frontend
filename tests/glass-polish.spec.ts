import { test, expect, type Page } from "@playwright/test";

// Glass polish (2026-12-28, docs/glass-guide.md): old --ws-* colours follow the glass theme, the Updates
// Settings menu is not covered, and on phones the profile save bar stays clear of the Stayblz AI orb.
const member = {
  id: "11111111-1111-4111-8111-111111111111", username: "m@example.test", displayName: "Mia Member", role: "customer", platformRole: "customer",
  email: "m@example.test", emailVerified: true, mfa: { enabled: false, verified: false },
  profile: { firstName: "Mia", lastName: "Member", country: "US", racingRole: "owner", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-30T00:00:00Z", updatesPopup: false },
};
const post = {
  id: "00000000-0000-4000-8000-000000000001", slug: "faster-racecards", kind: "update", title: "Faster racecards", summary: "Racecards load faster.",
  items: [], version: "0.16", audience: "public", pinned: false, popup: false, status: "published", publishedAt: "2026-11-17T08:00:00Z",
  authorLabel: "Stayblz team", updatedAt: "2026-11-17T08:00:00Z", readMinutes: 2, hasBody: false,
};

async function api(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0 } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [post], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/updates/reactions") return route.fulfill({ json: { reactions: {} } });
    return route.fulfill({ json: {} });
  });
}

test("account section bar uses the glass colours: a hairline and a teal active underline", async ({ page }) => {
  await api(page);
  await page.goto("/account/security");
  const nav = page.getByRole("navigation", { name: "Account sections" });
  await expect(nav).toBeVisible();
  const look = await nav.evaluate((el) => {
    const active = el.querySelector("a.active") as HTMLElement;
    return {
      line: getComputedStyle(el).borderBottomStyle,
      underline: getComputedStyle(active).borderBottomColor,
      text: getComputedStyle(active).color,
    };
  });
  expect(look.line).toBe("solid");
  // Before, --ws-gold was undefined inside the glass frame, so the underline fell back to black text colour.
  expect(look.underline).not.toBe("rgb(0, 0, 0)");
  expect(look.underline).not.toBe(look.text);
});

test("the Updates Settings menu drops over the filter bar instead of under it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await api(page);
  await page.goto("/updates");
  await page.getByRole("button", { name: "Settings" }).click();
  const panel = page.getByRole("group", { name: "Updates settings" });
  await expect(panel).toBeVisible();
  const onTop = await panel.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.bottom - 8);
    return !!hit && el.contains(hit);
  });
  expect(onTop).toBe(true);
});

test.describe("phones", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the profile save bar stops short of the Stayblz AI orb and its button is finger-sized", async ({ page }) => {
    await api(page);
    await page.goto("/account");
    const save = page.getByRole("button", { name: "Save profile" });
    await expect(save).toBeVisible();
    const box = await save.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    const orb = page.locator(".ai-ask").first();
    if (await orb.isVisible()) {
      const o = (await orb.boundingBox())!;
      const bar = (await page.locator(".pf-savebar").boundingBox())!;
      const overlaps = bar.x + bar.width > o.x && bar.y < o.y + o.height && bar.y + bar.height > o.y;
      expect(overlaps).toBe(false);
    }
  });
});
