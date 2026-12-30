import { test, expect, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "PH", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: true },
};

const post = (over: Record<string, unknown>) => ({
  id: "00000000-0000-4000-8000-000000000001",
  slug: "faster-racecards",
  kind: "update",
  title: "Faster racecards",
  summary: "Racecards open quicker.",
  items: [
    { tag: "new", text: "A brand-new racecard filter." },
    { tag: "fixed", text: "Dates show in your time zone." },
  ],
  version: "0.6",
  audience: "public",
  pinned: false,
  popup: true,
  status: "published",
  publishedAt: "2026-11-10T08:00:00Z",
  authorLabel: "Stayblz team",
  updatedAt: "2026-11-10T08:00:00Z",
  readMinutes: 1,
  hasBody: true,
  ...over,
});
const newest = post({});
const older = post({
  id: "00000000-0000-4000-8000-000000000002",
  slug: "safer-accounts",
  title: "Safer accounts and admin tools",
  kind: "announcement",
  publishedAt: "2026-11-09T08:00:00Z",
  popup: false,
});
const postBody = [
  "## Why it matters",
  "",
  "Racecards are **twice** as fast. [Read the FAQ](/faq) or [this](javascript:alert(1)).",
  "",
  "| Page | Before | After |",
  "|---|---|---|",
  "| Racecards | 4 s | 2 s |",
].join("\n");

/** Fake API. `me` null means signed out. Unmatched calls answer like an unavailable service. */
async function api(page: Page, me: Record<string, unknown> | null) {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh")
      return me ? route.fulfill({ json: { user: me } }) : route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/public/racing-overview")
      return route.fulfill({ json: { sections: { racecards: [], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] }, fetchedAt: "2026-11-10T00:00:00Z" } });
    if (path === "/api/updates") {
      const kind = url.searchParams.get("kind");
      const updates = [newest, older].filter((p) => !kind || p.kind === kind);
      return route.fulfill({ json: { updates, pinned: [], hasMore: false, signedIn: !!me } });
    }
    if (path === "/api/updates/faster-racecards")
      return route.fulfill({
        json: { update: { ...newest, body: postBody }, newer: null, older: { slug: older.slug, title: older.title } },
      });
    if (path.startsWith("/api/updates/"))
      return route.fulfill({ status: 404, json: { code: "not_found_or_members", error: "That update was not found." } });
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
}

test.describe("pages that can't be shown", () => {
  test("unknown addresses get a friendly 404, while real pages still ask signed-out people to log in", async ({ page }) => {
    await api(page, null);
    await page.goto("/this-does-not-exist");
    await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to the home page" })).toBeVisible();
    await page.goto("/messages/inbox-old-link");
    await expect(page).toHaveURL(/\/login$/);
    // Feeds, shared horses, Team tasks and the welcome page are real pages: log in, then come back.
    for (const path of ["/community", "/community/horses/00000000-0000-4000-8000-000000000099", "/tasks", "/welcome", "/tv"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toHaveCount(0);
    }
  });

  test("a signed-out link opens again after log in", async ({ page }) => {
    await api(page, null);
    await page.route("**/api/auth/login", (route) => route.fulfill({ json: { user: member } }));
    await page.goto("/tv");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email", { exact: true }).fill("member@example.test");
    await page.getByLabel("Password", { exact: true }).fill("TestPassword123");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/tv$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("STAYBLZ TV");
  });

  test("signed-in 404s keep the menu so people can carry on", async ({ page }) => {
    await api(page, member);
    await page.goto("/no-such-section");
    await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  });

  test("lost connections and unreachable servers show plain words, never browser errors", async ({ page, context }) => {
    await api(page, member);
    await page.goto("/account/preferences");
    await page.route("**/api/auth/preferences", (route) => route.abort("internetdisconnected"));
    await page.getByRole("switch", { name: /Email me Stayblz news/ }).click();
    await expect(page.getByRole("alert")).toContainText("We can't reach Stayblz right now");
    await expect(page.getByText(/Failed to fetch|TypeError|NetworkError/)).toHaveCount(0);
    await expect(page.getByRole("status", { name: "Connection status" })).toContainText("Can't reach Stayblz");
    await context.setOffline(true);
    await expect(page.getByRole("status", { name: "Connection status" })).toContainText("You're offline");
    await context.setOffline(false);
  });

  test("a slow first load says so plainly and offers the speed check, with no free-server or preview wording", async ({ page }) => {
    await page.route("**/api/auth/session", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 7500));
      await route.fulfill({ json: { user: null } });
    });
    await page.route("**/api/auth/me", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 7500));
      await route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    });
    await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 401, json: { error: "Sign in" } }));
    await page.goto("/login");
    await expect(page.getByText("Opening Stayblz…")).toBeVisible();
    await expect(page.getByText(/Still connecting\. This is taking longer than usual/)).toBeVisible({ timeout: 9000 });
    await expect(page.getByRole("link", { name: "Is it my internet or Stayblz?" })).toHaveAttribute("href", "/status");
    await expect(page.getByText(/free server|development preview|sleeps/i)).toHaveCount(0);
  });

  test("a device that was signed out last time gets the log in page at once, without the loading screen", async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/auth/me", async (route) => {
      await held;
      await route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    });
    await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 401, json: { error: "Sign in" } }));
    await page.addInitScript(() => localStorage.setItem("stayblz.session", "0"));
    await page.goto("/login");
    // The sign-in check hasn't answered yet, and the form is already there.
    await expect(page.getByRole("button", { name: "Log in", exact: true }).last()).toBeVisible();
    await expect(page.getByRole("status", { name: "Loading Stayblz" })).toHaveCount(0);
    release();
  });

  test("a device that was signed in last time asks about the sign-in before the app has loaded", async ({ page }) => {
    const asked: number[] = [];
    await page.route("**/api/auth/me", (route) => {
      asked.push(Date.now());
      return route.fulfill({ json: { user: member } });
    });
    await page.route("**/api/**", (route) => (route.request().url().includes("/api/auth/me") ? route.fallback() : route.fulfill({ json: {} })));
    await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
    await page.goto("/account/preferences");
    await expect(page.getByRole("heading", { name: /Preferences/ }).first()).toBeVisible();
    // public/boot.js asked once; the app used that answer instead of asking again.
    expect(asked).toHaveLength(1);
    expect(await page.evaluate(() => localStorage.getItem("stayblz.session"))).toBe("1");
  });
});

test("an expired sign-in pass is renewed before the app has loaded, with no extra questions", async ({ page }) => {
  const asked: string[] = [];
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      asked.push("me");
      return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    }
    if (path === "/api/auth/refresh") {
      asked.push("refresh");
      return route.fulfill({ json: { user: member } });
    }
    return route.fulfill({ json: {} });
  });
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
  await page.goto("/account/preferences");
  await expect(page.getByRole("heading", { name: /Preferences/ }).first()).toBeVisible();
  expect(asked).toEqual(["me", "refresh"]);
});

test("a device whose sign-in really ended gets the log in page after one try, and remembers it", async ({ page }) => {
  const asked: string[] = [];
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      asked.push(path.slice(10));
      return route.fulfill({ status: 401, json: { error: "Your session expired. Please log in again." } });
    }
    return route.fulfill({ json: {} });
  });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.setItem("stayblz.session", "1");
    sessionStorage.setItem("seeded", "1");
  });
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Log in", exact: true }).last()).toBeVisible();
  expect(asked).toEqual(["me", "refresh"]);
  expect(await page.evaluate(() => localStorage.getItem("stayblz.session"))).toBe("0");
});

test.describe("no preview or free-plan notices", () => {
  test("public pages carry no 'development preview' card or label; the footer links to Status & speed instead", async ({ page }) => {
    await api(page, null);
    for (const path of ["/faq", "/updates", "/login"]) {
      await page.goto(path);
      await page.waitForTimeout(500);
      await expect(page.getByText(/development preview/i)).toHaveCount(0);
      await expect(page.locator(".brief-notice")).toHaveCount(0);
    }
    await page.goto("/faq");
    await expect(page.getByRole("link", { name: "Status & speed" })).toHaveAttribute("href", "/status");
  });

  test("signed in: no preview card, and the footer has no preview label", async ({ page }) => {
    await api(page, member);
    await page.goto("/account/preferences");
    await page.waitForTimeout(600);
    await expect(page.getByText(/development preview/i)).toHaveCount(0);
    await expect(page.locator(".brief-notice", { hasText: /preview|free plan/i })).toHaveCount(0);
  });
});

test.describe("Updates", () => {
  const unseen = { ...member, preferences: { ...member.preferences, updatesSeenAt: "2026-11-01T00:00:00Z" } };

  test("the newest post pops up once after sign-in, and 'Got it' marks everything read", async ({ page }) => {
    await api(page, unseen);
    let saved: unknown;
    await page.route("**/api/auth/preferences", (route) => {
      saved = route.request().postDataJSON();
      return route.fulfill({ json: { user: { ...unseen, preferences: { ...unseen.preferences, updatesSeenAt: "2026-11-11T00:00:00Z" } } } });
    });
    // Signed in, the home address goes straight to the dashboard, where the pop-up shows once.
    await page.goto("/");
    await expect(page).toHaveURL(/\/dashboard$/);
    // A small note in the corner (2026-12-09), never a dialog over the page.
    const note = page.getByRole("note", { name: "New on Stayblz" });
    await expect(note).toContainText("Faster racecards");
    await expect(note.getByRole("link", { name: "Read" })).toHaveAttribute("href", /\/updates\/faster-racecards$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Updates (2 new posts)" })).toBeVisible();
    await note.getByRole("button", { name: "Dismiss" }).click();
    await expect(note).toHaveCount(0);
    expect(saved).toEqual({ updatesSeen: true });
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Updates", exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("note", { name: "New on Stayblz" })).toHaveCount(0);
  });

  test("'Don't show pop-ups again' turns them off; the Updates page keeps every post", async ({ page }) => {
    await api(page, unseen);
    let saved: unknown;
    await page.route("**/api/auth/preferences", (route) => {
      saved = route.request().postDataJSON();
      return route.fulfill({
        json: { user: { ...unseen, preferences: { ...unseen.preferences, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: false } } },
      });
    });
    await page.goto("/dashboard");
    const note = page.getByRole("note", { name: "New on Stayblz" });
    await expect(note).toContainText("Faster racecards");
    await note.getByRole("button", { name: "Don't show these" }).click();
    await expect(note).toHaveCount(0);
    expect(saved).toEqual({ updatesPopup: false, updatesSeen: true });
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Updates/ }).click();
    await expect(page.getByRole("heading", { name: "Updates", exact: true, level: 1 })).toBeVisible();
    // The pop-up preference lives in the small Updates settings menu.
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(page.getByRole("checkbox", { name: /Pop-up for new posts/ })).not.toBeChecked();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("checkbox", { name: /Pop-up for new posts/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Safer accounts and admin tools" })).toBeVisible();
  });

  test("anyone can browse, filter and read posts without an account; old Bulletin links still work", async ({ page }) => {
    await api(page, null);
    await page.goto("/bulletin");
    await expect(page).toHaveURL(/\/updates$/);
    await expect(page.getByRole("link", { name: "Faster racecards" })).toBeVisible();
    await page.getByRole("button", { name: "Announcements" }).click();
    await expect(page).toHaveURL(/kind=announcement/);
    await expect(page.getByRole("link", { name: "Faster racecards" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Safer accounts and admin tools" })).toBeVisible();
    await page.getByRole("button", { name: "All", exact: true }).click();
    await page.getByRole("link", { name: "Faster racecards" }).click();
    await expect(page.getByRole("heading", { name: "Faster racecards", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "New" })).toContainText("A brand-new racecard filter.");
    await expect(page.getByRole("region", { name: "Fixed" })).toContainText("Dates show in your time zone.");
    await expect(page.getByRole("heading", { name: "Why it matters" })).toBeVisible();
    await expect(page.locator(".rt strong")).toHaveText("twice");
    await expect(page.getByRole("link", { name: "Read the FAQ" })).toHaveAttribute("href", "/faq");
    await expect(page.getByRole("link", { name: "this", exact: true })).toHaveCount(0);
    await expect(page.getByRole("cell", { name: "2 s" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Older.*Safer accounts/ })).toBeVisible();
    await page.goto("/updates/members-secret");
    await expect(page.getByText(/for members only/)).toBeVisible();
  });

  test("admins write, preview and publish posts; customers never see the tools", async ({ page }) => {
    await api(page, member);
    await page.goto("/updates");
    await expect(page.getByRole("heading", { name: "Updates", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Write a post" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Manage Updates" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Updates sections" })).toHaveCount(0);
    await page.goto("/admin/updates");
    await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
    await page.goto("/updates/manage");
    await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();

    const admin = { ...member, role: "admin", platformRole: "admin" };
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await api(page, admin);
    let sent: Record<string, unknown> = {};
    await page.route("**/api/admin/updates**", (route) => {
      if (route.request().method() === "POST") {
        sent = route.request().postDataJSON();
        return route.fulfill({ status: 201, json: { update: { ...newest, ...sent, publishedAt: new Date(Date.now() - 60_000).toISOString(), id: "00000000-0000-4000-8000-000000000009" } } });
      }
      return route.fulfill({ json: { updates: [{ ...newest, ...sent, id: "00000000-0000-4000-8000-000000000009" }] } });
    });
    await page.goto("/updates");
    await page.getByRole("link", { name: "Write a post" }).click();
    await expect(page.getByRole("heading", { name: "New post", level: 1 })).toBeVisible();
    await page.getByLabel("Title").fill("Stable feed photos");
    await expect(page.getByLabel("Web address")).toHaveValue("stable-feed-photos");
    await page.getByLabel("Change line 1").fill("Add photos to stable feed posts.");
    await page.getByRole("button", { name: "Add a line" }).click();
    await page.getByLabel("Label for line 2").selectOption("fixed");
    await page.getByLabel("Change line 2").fill("Long names no longer overlap.");
    await page.getByLabel(/Full post/).fill("## Try it\n\nOpen **Team feed**.");
    await page.getByRole("radio", { name: /Members only/ }).check();
    const preview = page.getByRole("complementary", { name: "Preview" });
    await expect(preview.getByRole("heading", { name: "Stable feed photos" })).toBeVisible();
    await expect(preview.getByText("Members only")).toBeVisible();
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Published" })).toBeVisible();
    expect(sent).toMatchObject({
      title: "Stable feed photos",
      slug: "stable-feed-photos",
      status: "published",
      audience: "members",
      items: [
        { tag: "new", text: "Add photos to stable feed posts." },
        { tag: "fixed", text: "Long names no longer overlap." },
      ],
    });
    await expect(page).toHaveURL(/\/updates\/manage\/00000000-0000-4000-8000-000000000009$/);
    // Managing posts lives inside Updates: no separate menu entry, and old links still work.
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Manage/ })).toHaveCount(0);
    await page.goto("/admin/updates");
    await expect(page).toHaveURL(/\/updates\/manage$/);
    await expect(page.getByRole("heading", { name: "Manage posts", level: 1 })).toBeVisible();
    const sections = page.getByRole("navigation", { name: "Updates sections" });
    await sections.getByRole("link", { name: "Feed" }).click();
    await expect(page.getByRole("heading", { name: "Updates", level: 1 })).toBeVisible();
  });
});

test.describe("sign-up, email links and sign-in", () => {
  test("sign-up needs the one agreement, then the emailed link verifies the account", async ({ page }) => {
    await api(page, null);
    let signups = 0;
    let body: Record<string, unknown> = {};
    await page.route("**/api/auth/signup", (route) => {
      signups++;
      body = route.request().postDataJSON();
      return route.fulfill({ status: 202, json: { requiresVerification: true, message: "We sent a verification link." } });
    });
    let confirm: unknown;
    await page.route("**/api/auth/confirm", (route) => {
      confirm = route.request().postDataJSON();
      return route.fulfill({ json: { user: member } });
    });
    await page.goto("/signup");
    await page.getByLabel("First name", { exact: true }).fill("Fia");
    await page.getByLabel("Last name", { exact: true }).fill("Farrier");
    await page.getByLabel("Email address", { exact: true }).fill("fia@example.test");
    await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
    await page.getByLabel("Confirm password", { exact: true }).fill("TestOnlyPassword123");
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    // The browser's own required-field check stops the form before anything is sent.
    const terms = page.getByRole("checkbox", { name: /I agree to the Terms of Service/ });
    expect(await terms.evaluate((box) => (box as HTMLInputElement).validity.valid)).toBe(false);
    expect(signups).toBe(0);
    await terms.check();
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    expect(body).toMatchObject({
      firstName: "Fia",
      lastName: "Farrier",
      email: "fia@example.test",
      password: "TestOnlyPassword123",
      acceptTerms: true,
      ageConfirmed: true,
      marketingOptIn: false,
    });
    // Opening the link in the email.
    await page.goto("/auth/confirm?token_hash=fixture-signup-link-1234&type=email");
    await expect(page.getByRole("heading", { name: "You're verified" })).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/confirm$/);
    expect(confirm).toEqual({ tokenHash: "fixture-signup-link-1234", type: "email" });
    await page.getByRole("link", { name: "Continue to Stayblz" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("a password reset is finished from the emailed link", async ({ page }) => {
    await api(page, null);
    await page.route("**/api/auth/forgot-password", (route) => route.fulfill({ status: 202, json: { message: "If the address can receive this request, an email will arrive shortly." } }));
    const calls: unknown[] = [];
    await page.route("**/api/auth/confirm", (route) => {
      calls.push(route.request().postDataJSON());
      return route.fulfill({ json: { user: member } });
    });
    await page.route("**/api/auth/password", (route) => {
      calls.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto("/login");
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.getByLabel("Email address", { exact: true }).fill("member@example.test");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    await page.goto("/auth/confirm?token_hash=fixture-recovery-link-1234&type=recovery");
    await page.getByLabel("New password", { exact: true }).fill("BrandNewPassword123");
    await page.getByLabel("Confirm password", { exact: true }).fill("BrandNewPassword123");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("heading", { name: "Password saved" })).toBeVisible();
    expect(calls).toEqual([
      { tokenHash: "fixture-recovery-link-1234", type: "recovery" },
      { password: "BrandNewPassword123", confirmPassword: "BrandNewPassword123" },
    ]);
  });

  test("a reset link is used once: a refused password is retried without opening the link again", async ({ page }) => {
    await api(page, null);
    let confirms = 0;
    await page.route("**/api/auth/confirm", (route) => {
      confirms++;
      return route.fulfill({ json: { user: member } });
    });
    const passwords: unknown[] = [];
    await page.route("**/api/auth/password", (route) => {
      passwords.push(route.request().postDataJSON());
      return passwords.length === 1
        ? route.fulfill({ status: 400, json: { code: "same_password", error: "Choose a password that is different from your current one." } })
        : route.fulfill({ json: { ok: true } });
    });
    await page.goto("/auth/confirm?token_hash=fixture-recovery-link-5678&type=recovery");
    await page.getByLabel("New password", { exact: true }).fill("OldPasswordAgain123");
    await page.getByLabel("Confirm password", { exact: true }).fill("OldPasswordAgain123");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("alert")).toContainText("different from your current one");
    await page.getByLabel("New password", { exact: true }).fill("BrandNewPassword123");
    await page.getByLabel("Confirm password", { exact: true }).fill("BrandNewPassword123");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("heading", { name: "Password saved" })).toBeVisible();
    expect(confirms).toBe(1);
    expect(passwords).toHaveLength(2);
  });

  test("with 2-step login on, a reset link asks for the authenticator code before the new password", async ({ page }) => {
    await api(page, null);
    const calls: string[] = [];
    await page.route("**/api/auth/confirm", (route) => {
      calls.push("confirm");
      return route.fulfill({ json: { user: { ...member, mfa: { enabled: true, verified: false }, mfaPending: true } } });
    });
    await page.route("**/api/auth/mfa/verify", (route) => {
      calls.push("mfa:" + route.request().postDataJSON().code);
      return route.fulfill({ json: { user: { ...member, mfa: { enabled: true, verified: true }, mfaPending: false } } });
    });
    await page.route("**/api/auth/password", (route) => {
      calls.push("password");
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto("/auth/confirm?token_hash=fixture-recovery-link-9012&type=recovery");
    await expect(page.getByRole("heading", { name: "2-step login" })).toBeVisible();
    await page.getByLabel("6-digit code").fill("445566");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByLabel("New password", { exact: true }).fill("BrandNewPassword123");
    await page.getByLabel("Confirm password", { exact: true }).fill("BrandNewPassword123");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("heading", { name: "Password saved" })).toBeVisible();
    expect(calls).toEqual(["confirm", "mfa:445566", "password"]);
  });

  test("the reset inbox sends a new link and can switch address; an expired link says so", async ({ page }) => {
    await api(page, null);
    const requested: string[] = [];
    await page.route("**/api/auth/forgot-password", (route) => {
      requested.push(route.request().postDataJSON().email);
      return route.fulfill({ status: 202, json: { message: "If the address can receive this request, an email will arrive shortly." } });
    });
    await page.route("**/api/auth/confirm", (route) =>
      route.fulfill({
        status: 400,
        json: { code: "link_invalid", error: "This link has expired or was already used. Request a new email and use the newest link." },
      }),
    );
    await page.goto("/login");
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.getByLabel("Email address", { exact: true }).fill("member@example.test");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await page.getByRole("button", { name: "Send a new link" }).click();
    await expect.poll(() => requested).toEqual(["member@example.test", "member@example.test"]);
    await expect(page.getByRole("status").filter({ hasText: "Sent." })).toBeVisible();
    await page.getByRole("button", { name: "Use a different email" }).click();
    await expect(page.getByLabel("Email address", { exact: true })).toBeEditable();
    // A link was just sent, so the button waits a minute before sending again.
    await expect(page.getByRole("button", { name: /Try again in \d+s/ })).toBeDisabled();
    await page.goto("/auth/confirm?token_hash=fixture-old-link-123456&type=recovery");
    await expect(page.getByRole("heading", { name: "This link didn't work" })).toBeVisible();
    await expect(page.getByText("expired or was already used")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to log in" })).toBeVisible();
  });

  test("'Keep me signed in' can be turned off for shared computers", async ({ page }) => {
    await api(page, null);
    let body: Record<string, unknown> = {};
    await page.route("**/api/auth/login", (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({ json: { user: member } });
    });
    await page.goto("/login");
    await expect(page.getByRole("switch", { name: /Keep me signed in/ })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("switch", { name: /Keep me signed in/ }).click();
    await page.getByLabel("Email", { exact: true }).fill("member@example.test");
    await page.getByLabel("Password", { exact: true }).fill("whatever-password");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(body.remember).toBe(false);
  });

  test("'This wasn't me' strips the token from the address and removes the sign-up only after a click", async ({ page }) => {
    await api(page, null);
    let sent: unknown;
    await page.route("**/api/auth/not-me", (route) => {
      sent = route.request().postDataJSON();
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto("/auth/not-me?token_hash=abcdefghijklmnop1234");
    await expect(page).toHaveURL(/\/auth\/not-me$/);
    await expect(page.getByRole("heading", { name: "Didn't sign up for Stayblz?" })).toBeVisible();
    expect(sent).toBeUndefined();
    await page.getByRole("button", { name: "Yes, remove this sign-up" }).click();
    await expect(page.getByRole("heading", { name: "Sign-up removed" })).toBeVisible();
    expect(sent).toEqual({ tokenHash: "abcdefghijklmnop1234" });
  });

  test("Terms and Privacy pages are public and linked from sign-up", async ({ page }) => {
    await api(page, null);
    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
    await expect(page.locator("#account-h")).toHaveText("Your account");
    await expect(page.getByRole("heading", { name: "No copying or knock-offs" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "No bots or automated access" })).toBeVisible();
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Privacy Notice", level: 1 })).toBeVisible();
  });
});

test.describe("account area", () => {
  test("Profile, Security and Preferences are separate pages with real controls", async ({ page }) => {
    await api(page, member);
    let logoutBody: unknown;
    await page.route("**/api/auth/logout", (route) => {
      logoutBody = route.request().postDataJSON();
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto("/account");
    const sections = page.getByRole("navigation", { name: "Account sections" });
    await expect(page.getByRole("heading", { name: "Profile", level: 1 })).toBeVisible();
    await expect(page.getByRole("textbox", { name: /^Bio/ })).toBeVisible();
    await sections.getByRole("link", { name: "Preferences" }).click();
    await expect(page.getByRole("switch", { name: /Dark mode/ })).toBeVisible();
    await sections.getByRole("link", { name: "Security" }).click();
    await expect(page.getByRole("heading", { name: "Password" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out of all devices" }).click();
    const sure = page.getByRole("alertdialog", { name: "Sign out on every device?" });
    await sure.getByRole("button", { name: "Sign out everywhere" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(logoutBody).toEqual({ everywhere: true });
  });

  test("account pages fit a phone screen in both themes", async ({ page }) => {
    await api(page, member);
    await page.setViewportSize({ width: 320, height: 720 });
    for (const theme of ["light", "dark"]) {
      await page.addInitScript((t) => localStorage.setItem("stayblz.theme", t), theme);
      for (const path of ["/account", "/account/security", "/account/preferences", "/updates", "/updates/faster-racecards", "/nowhere"]) {
        await page.goto(path);
        await expect(page.locator("h1").first()).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${theme} ${path}`).toBeLessThanOrEqual(1);
      }
    }
  });
});

test.describe("navigation", () => {
  test("pressing / jumps to search, but not while typing in a field", async ({ page }) => {
    await api(page, member);
    await page.goto("/updates");
    await expect(page.getByRole("heading", { name: "Updates", level: 1 })).toBeVisible();
    // Under a busy test run the key can arrive before the shortcut listener is attached; retry it.
    await expect(async () => {
      await page.keyboard.press("/");
      await expect(page.getByRole("combobox", { name: "Search members, horses and racing records" })).toBeFocused({ timeout: 1000 });
    }).toPass({ timeout: 8000 });
    await page.getByRole("searchbox", { name: "Search updates" }).click();
    await page.keyboard.type("a/b");
    await expect(page.getByRole("searchbox", { name: "Search updates" })).toHaveValue("a/b");
  });
});
