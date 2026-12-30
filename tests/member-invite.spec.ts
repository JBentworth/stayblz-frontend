import { test, expect, type Page } from "@playwright/test";
import { mockWorkspace } from "./workspace-fixture";

const ME = "a1111111-1111-4111-8111-111111111111";
const INVITER = "b2222222-2222-4222-8222-222222222222";
const member = { id: ME, username: "mia", displayName: "Mia Archer", role: "member", email: "mia@example.test", emailVerified: true, profile: { firstName: "Mia", lastName: "Archer", country: "US", racingRole: "fan" } };

const overview = {
  today: "2026-12-26",
  building: false,
  tracks: [
    { slug: "aqueduct", name: "Aqueduct", country: "us", codes: ["gallops"] },
    { slug: "gulfstream-park", name: "Gulfstream Park", country: "us", codes: ["gallops"] },
  ],
  counts: { meetingsToday: 2, racesToday: 18, resultsToday: 0, stakesAhead: 0 },
  upcoming: [],
  results: [],
  stakes: { upcoming: [], results: [] },
  inForm: [
    { name: "Fast Fox", code: "gallops", countries: ["us"], starts: 3, wins: 2, trainer: "T. One" },
    { name: "Slow Joe", code: "gallops", countries: ["us"], starts: 3, wins: 1, trainer: "T. Two" },
    { name: "Back Marker", code: "gallops", countries: ["us"], starts: 2, wins: 0, trainer: null },
    { name: "Fourth Horse", code: "gallops", countries: ["us"], starts: 4, wins: 0, trainer: null },
  ],
};

type Opts = { signedIn?: boolean; preview?: unknown; signupBodies?: unknown[]; follows?: unknown[]; events?: unknown[] };

async function mockApi(page: Page, opts: Opts = {}) {
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: opts.signedIn ? member : null });
    if (path === "/api/public/invite-preview") {
      const ref = new URL(req.url()).searchParams.get("ref");
      if (opts.preview) return json(opts.preview);
      return json(ref === INVITER ? { valid: true, displayName: "Jason Berry", roleLabel: "Owner", horses: [{ id: "h1", name: "Daybreak" }] } : { valid: false });
    }
    if (path === "/api/auth/signup") {
      opts.signupBodies?.push(req.postDataJSON());
      return json({ requiresVerification: false, user: member });
    }
    if (path === "/api/stayblz-data/formfav/overview") return json(overview);
    if (path === "/api/my-racing/virtual" && req.method() === "POST") {
      opts.follows?.push(req.postDataJSON());
      return json({ horse: { id: "v1" } }, 201);
    }
    if (path === "/api/dashboard/growth/events") {
      opts.events?.push(req.postDataJSON());
      return json({ ok: true, saved: true });
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: "s1", name: "Test Barn", role: "owner" }] });
    if (path === "/api/public/racing-overview") return json({ sections: { racecards: [], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] }, fetchedAt: "2026-12-26T00:00:00Z" });
    return json({}, 200);
  });
  await mockWorkspace(page);
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
}

async function fillSignup(page: Page) {
  await page.getByLabel("First name", { exact: true }).fill("Mia");
  await page.getByLabel("Last name", { exact: true }).fill("Archer");
  await page.getByLabel("Email address", { exact: true }).fill("mia@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByLabel("Confirm password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }).check();
}

for (const vp of [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test.describe(`/join ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("without ref shows Join Stayblz and the signup form", async ({ page }) => {
      await mockApi(page);
      const res = await page.goto("/join");
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Join Stayblz" })).toBeVisible();
      await expect(page.getByText("Free live racing on Stayblz TV")).toBeVisible();
      await expect(page.getByRole("form", { name: "Create your Stayblz account" })).toBeVisible();
      await noOverflow(page);
    });

    test("with ref shows the inviter and keeps ref + utm through signup, landing on /join/start", async ({ page }) => {
      const signupBodies: Record<string, unknown>[] = [];
      await mockApi(page, { signupBodies });
      await page.goto(`/join?ref=${INVITER}&utm_source=member_invite&utm_medium=share&utm_campaign=invite_v1`);
      await expect(page.getByRole("heading", { name: "Jason Berry invited you to Stayblz" })).toBeVisible();
      await expect(page.getByText("Daybreak")).toBeVisible();
      await noOverflow(page);
      await fillSignup(page);
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page).toHaveURL(/\/join\/start$/);
      expect(signupBodies).toHaveLength(1);
      expect(signupBodies[0]).toMatchObject({ ref: INVITER, utm_source: "member_invite", utm_medium: "share", utm_campaign: "invite_v1" });
    });

    test("invalid ref falls back to Join Stayblz", async ({ page }) => {
      await mockApi(page);
      await page.goto("/join?ref=not-a-uuid");
      await expect(page.getByRole("heading", { name: "Join Stayblz" })).toBeVisible();
      await noOverflow(page);
    });
  });

  test.describe(`Invite sheet ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("opens from the menu, copies the link, offers text share, and shows the barn tab", async ({ page, context }) => {
      const events: Record<string, unknown>[] = [];
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await mockApi(page, { signedIn: true, events });
      await page.goto("/dashboard");
      await page.locator(".mi-invite-btn").click();
      const sheet = page.getByTestId("invite-sheet");
      await expect(sheet).toBeVisible();
      const link = await page.locator("#mi-link").inputValue();
      expect(link).toBe(`${new URL(page.url()).origin}/join?ref=${ME}&utm_source=member_invite&utm_medium=share&utm_campaign=invite_v1`);
      await sheet.getByRole("button", { name: "Copy link" }).click();
      await expect(sheet.getByRole("button", { name: "Copied" })).toBeVisible();
      await expect(sheet.getByText("Share via Text")).toBeVisible();
      const box = await sheet.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
      await noOverflow(page);
      await page.getByRole("tab", { name: "Invite an owner to my barn" }).click();
      await expect(page.getByRole("link", { name: "Open Barn Office clients" })).toHaveAttribute("href", "/workspace/billing/clients");
      await noOverflow(page);
      await expect.poll(() => events.some((e) => e.stepKey === "share_or_invite")).toBe(true);
    });
  });

  test.describe(`hook screen ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("picks horses, caps at 3, and offers TV, Claim Game, Dashboard, and Skip", async ({ page }) => {
      const follows: Record<string, unknown>[] = [];
      await mockApi(page, { signedIn: true, follows });
      await page.addInitScript((ref) => sessionStorage.setItem("stayblz.join.ref", ref), INVITER);
      await page.goto("/join/start");
      await expect(page.getByRole("heading", { name: "Pick 1–3 horses to follow" })).toBeVisible();
      await expect(page.getByRole("button", { name: /Daybreak/ })).toBeVisible();
      await expect(page.getByTestId("join-tracks")).toContainText("Aqueduct");
      for (const name of ["Daybreak", "Fast Fox", "Slow Joe"]) {
        await page.getByRole("button", { name: new RegExp(name) }).click();
      }
      await expect(page.getByText("Following 3 horses.")).toBeVisible();
      expect(follows).toHaveLength(3);
      expect(follows[0]).toMatchObject({ source: "community", communityHorseId: "h1" });
      await page.getByRole("button", { name: /Back Marker/ }).click();
      await expect(page.getByText(/You can pick up to 3 here/)).toBeVisible();
      expect(follows).toHaveLength(3);
      await expect(page.getByRole("link", { name: "Watch Stayblz TV (Free)" })).toHaveAttribute("href", "/tv");
      await expect(page.getByRole("link", { name: "Play Claim Game" })).toHaveAttribute("href", "/claim-game");
      await expect(page.getByRole("link", { name: "Go to Dashboard" })).toHaveAttribute("href", "/dashboard");
      await expect(page.getByRole("link", { name: "Skip for now" })).toHaveAttribute("href", "/dashboard");
      await noOverflow(page);
      await page.getByRole("link", { name: "Skip for now" }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
    });
  });
}

test("signed-in /join says already signed in; signed-out /join/start goes to /join", async ({ page }) => {
  await mockApi(page, { signedIn: true });
  await page.goto("/join");
  await expect(page.getByRole("heading", { name: "You're already signed in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Invite" })).toBeVisible();
});

test("existing invite routes are untouched", async ({ page }) => {
  await mockApi(page);
  await page.goto("/join/start?ref=" + INVITER);
  await expect(page).toHaveURL(new RegExp(`/join\\?ref=${INVITER}$`));
});

test("the older Invite & Share Stayblz card shows and copies the /join invite link", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockApi(page, { signedIn: true });
  await page.route("**/api/dashboard/growth", (route) =>
    route.fulfill({
      json: {
        items: [],
        steps: [],
        dismissed: true,
        referral: { code: ME, inviteUrl: `https://stayblz-app.com/?ref=${ME}&utm_source=invite&utm_medium=referral&utm_campaign=member_invite`, joinedCount: 2 },
      },
    }),
  );
  await page.goto("/dashboard");
  const card = page.locator("#gd-invite");
  await expect(card.getByRole("heading", { name: "Invite & Share Stayblz" })).toBeVisible();
  const expected = `${new URL(page.url()).origin}/join?ref=${ME}&utm_source=member_invite&utm_medium=share&utm_campaign=invite_v1`;
  await expect(card.locator(".gd-invite-url")).toHaveText(expected);
  await card.getByRole("button", { name: "Copy link" }).click();
  await expect(card.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
  await card.getByRole("button", { name: "Invite" }).click();
  await expect(page.getByTestId("invite-sheet")).toBeVisible();
  await expect(page.getByLabel("Your invite link")).toHaveValue(expected);
});

test("the dashboard invite card shows the header invite link even when growth is still loading", async ({ page }) => {
  await mockApi(page, { signedIn: true });
  await page.route("**/api/dashboard/growth", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 20_000));
    await route.fulfill({ json: { items: [], steps: [], dismissed: true } });
  });
  await page.goto("/dashboard");
  const card = page.locator("#gd-invite");
  const expected = `${new URL(page.url()).origin}/join?ref=${ME}&utm_source=member_invite&utm_medium=share&utm_campaign=invite_v1`;
  await expect(card.locator(".gd-invite-url")).toHaveText(expected, { timeout: 5000 });
  await expect(card.getByRole("button", { name: "Copy link" })).toBeEnabled();
  await expect(card.getByText("Your personal invite link will show here when it's ready.")).toHaveCount(0);
});
