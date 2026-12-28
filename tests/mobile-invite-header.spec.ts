import { test, expect, type Page } from "@playwright/test";
import { mockWorkspace } from "./workspace-fixture";

// The header Invite button used to render as an empty, narrow vertical pill on phones:
// the <=520px rule hid every <span> in it, including the "＋" glyph.
const ME = "a1111111-1111-4111-8111-111111111111";
const member = { id: ME, username: "mia", displayName: "Mia Archer", role: "member", email: "mia@example.test", emailVerified: true, profile: { firstName: "Mia", lastName: "Archer", country: "US", racingRole: "fan" } };

async function mockApi(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [{ id: "s1", name: "Test Barn", role: "owner" }] });
    return json({}, 200);
  });
  await mockWorkspace(page);
}

for (const vp of [
  { name: "iPhone 390x844", width: 390, height: 844, mobile: true },
  { name: "small phone 375x667", width: 375, height: 667, mobile: true },
  { name: "desktop 1280x800", width: 1280, height: 800, mobile: false },
]) {
  test(`header Invite button is visible and balanced at ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await mockApi(page);
    await page.goto("/dashboard");

    const btn = page.locator(".gx-actions .mi-invite-btn");
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute("aria-label", "Invite");
    await expect(btn).toHaveAttribute("title", "Invite");

    const box = (await btn.boundingBox())!;
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);
    // Never a narrow vertical capsule: width is at least ~80% of height.
    expect(box.width / box.height).toBeGreaterThanOrEqual(0.8);
    // Inside the header, fully on screen.
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
    const header = (await page.locator(".gx-header").first().boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(header.y - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(header.y + header.height + 1);

    // A visible, non-zero icon drawn in a color different from what is behind it.
    const icon = btn.locator("svg.mi-invite-icon");
    await expect(icon).toBeVisible();
    const iconBox = (await icon.boundingBox())!;
    expect(iconBox.width).toBeGreaterThanOrEqual(14);
    expect(iconBox.height).toBeGreaterThanOrEqual(14);
    const colors = await icon.evaluate((el) => {
      const stroke = getComputedStyle(el).stroke;
      let node: Element | null = el.parentElement;
      let bg = "rgba(0, 0, 0, 0)";
      while (node) {
        const c = getComputedStyle(node).backgroundColor;
        if (c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent") { bg = c; break; }
        node = node.parentElement;
      }
      return { stroke, bg, opacity: getComputedStyle(el).opacity };
    });
    expect(colors.stroke).not.toBe(colors.bg);
    expect(Number(colors.opacity)).toBeGreaterThan(0.3);

    const label = btn.locator(".mi-invite-label");
    if (vp.mobile) {
      await expect(label).toBeHidden();
      // Matches the neighboring search icon button's footprint.
      const search = (await page.locator("#header-search").boundingBox())!;
      expect(Math.abs(box.width - search.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(box.height - search.height)).toBeLessThanOrEqual(2);
    } else {
      await expect(label).toBeVisible();
      await expect(label).toHaveText("Invite");
      expect(box.width).toBeGreaterThan(box.height);
    }

    // No horizontal overflow of the page or the header actions.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    const actions = (await page.locator(".gx-actions").boundingBox())!;
    expect(actions.x + actions.width).toBeLessThanOrEqual(vp.width + 1);

    await btn.click();
    await expect(page.getByTestId("invite-sheet")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Invite a racing friend" })).toBeVisible();
  });
}

test("header Invite icon stays visible in dark mode on iPhone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
  await page.goto("/dashboard");
  await page.evaluate(() => { document.documentElement.setAttribute("data-theme", "dark"); });
  const btn = page.locator(".gx-actions .mi-invite-btn");
  const icon = btn.locator("svg.mi-invite-icon");
  await expect(icon).toBeVisible();
  const box = (await btn.boundingBox())!;
  expect(box.width / box.height).toBeGreaterThanOrEqual(0.8);
  const stroke = await icon.evaluate((el) => getComputedStyle(el).stroke);
  const m = stroke.match(/\d+(\.\d+)?/g)!.map(Number);
  // Light strokes on the dark header.
  expect((m[0] + m[1] + m[2]) / 3).toBeGreaterThan(120);
});
