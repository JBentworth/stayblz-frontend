import { TERMS_VERSION } from "../src/content/legal";
import { mockWorkspace } from "./workspace-fixture";
import { test, expect } from "@playwright/test";
const user = {
  id: "member-1",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: {
    firstName: "Member",
    lastName: "User",
    country: "PH",
    racingRole: "fan",
  },
};
test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/public/racing-overview")
      return route.fulfill({
        json: {
          sections: {
            racecards: [],
            results: [],
            workouts: [],
            horses: [],
            jockeys: [],
            trainers: [],
            stakes: [],
            notes: [],
          },
          fetchedAt: "2026-11-01T00:00:00Z",
        },
      });
    if (path.startsWith("/api/racing/published/"))
      return route.fulfill({ json: { records: [], nextOffset: null } });
    return route.fulfill({ status: 401, json: { error: "Not signed in." } });
  });
});
/** The one sign-up page: name, email, password and the one agreement, ready for "Create account". */
async function fillSignup(page: import("@playwright/test").Page, confirm = "TestOnlyPassword123") {
  await page.getByLabel("First name", { exact: true }).fill("Mia");
  await page.getByLabel("Last name", { exact: true }).fill("Archer");
  await page.getByLabel("Email address", { exact: true }).fill("member@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByLabel("Confirm password", { exact: true }).fill(confirm);
  await page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }).check();
}
test("sign-up asks only for name, email, password and one agreement, then says to open the emailed link", async ({
  page,
}) => {
  let calls = 0;
  let saved: unknown;
  await page.route("**/api/auth/signup", async (route) => {
    calls++;
    saved = route.request().postDataJSON();
    await new Promise((resolve) => setTimeout(resolve, 150));
    await route.fulfill({ status: 202, json: { requiresVerification: true, message: "We sent a verification link." } });
  });
  await page.goto("/signup");
  // No racing details on sign-up any more: they come after verifying ("Finish your profile").
  await expect(page.getByRole("combobox", { name: "Country", exact: true })).toHaveCount(0);
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toBeVisible();
  await expect(page.locator(".au-inbox")).toContainText("member@example.test");
  // Link only: no box for a code.
  await expect(page.getByLabel(/code/i)).toHaveCount(0);
  expect(calls).toBe(1);
  expect(saved).toMatchObject({ firstName: "Mia", lastName: "Archer", email: "member@example.test" });
  expect(saved).not.toHaveProperty("country");
  expect(saved).not.toHaveProperty("role");
  expect(saved).toMatchObject({ acceptTerms: true, ageConfirmed: true, termsVersion: TERMS_VERSION });
  expect(await page.evaluate(() => localStorage.getItem("stayblz.token"))).toBe(null);
});
test("immediate signup with a session skips Check your inbox and opens Stayblz", async ({ page }) => {
  const created = {
    ...user,
    displayName: "Mia Archer",
    profile: { firstName: "Mia", lastName: "Archer", country: "", racingRole: "" },
  };
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({ json: { requiresVerification: false, user: created } }),
  );
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { name: "Finish your profile, Mia" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toHaveCount(0);
  await expect(page.getByText("Registration could not be confirmed")).toHaveCount(0);
});
test("password mismatch stays in the form without a signup request", async ({ page }) => {
  let posts = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/auth/signup")) posts++;
  });
  await page.goto("/signup");
  await fillSignup(page, "DifferentPassword123");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Passwords do not match.");
  expect(posts).toBe(0);
  await expect(page.getByLabel("First name")).toHaveValue("Mia");
});
test("logo Easter egg toggles a persistent shared dark theme with keyboard support", async ({
  page,
}) => {
  // The logo switch lives in the header of the other public pages (the log in page has its own small bar).
  await page.goto("/faq");
  const logo = page.getByRole("button", {
    name: /Stayblz logo: switch to dark mode/,
  });
  await logo.hover();
  expect(
    await page
      .locator(".ld-brand-toggle .ld-brand-symbol")
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("ld-horse-nod");
  await logo.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const darkLogo = page.getByRole("button", {
    name: /Stayblz logo: switch to light mode/,
  });
  await darkLogo.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
test("confirmation removes tokens from the URL and consumes them only once under StrictMode", async ({
  page,
}) => {
  let confirmations = 0;
  await page.route("**/api/auth/confirm", (route) => {
    confirmations++;
    expect(route.request().postDataJSON()).toMatchObject({
      accessToken: "fixture-access",
      refreshToken: "fixture-refresh",
    });
    return route.fulfill({ json: { user } });
  });
  await page.goto(
    "/#access_token=fixture-access&refresh_token=fixture-refresh&type=signup",
  );
  await expect(
    page.getByRole("heading", { name: "You're verified", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/confirm$/);
  expect(confirmations).toBe(1);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "fixture-access",
  );
});
test("password recovery uses a confirmed session and returns to login after saving", async ({
  page,
}) => {
  await page.route("**/api/auth/confirm", (route) =>
    route.fulfill({ json: { user } }),
  );
  let passwordChanges = 0;
  await page.route("**/api/auth/password", (route) => {
    passwordChanges++;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto(
    "/auth/confirm?recovery=1#access_token=fixture-access&refresh_token=fixture-refresh&type=recovery",
  );
  await page
    .getByLabel("New password", { exact: true })
    .fill("NewTestOnlyPassword123");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("NewTestOnlyPassword123");
  await page
    .getByRole("button", { name: "Save password", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Password saved", exact: true }),
  ).toBeVisible();
  expect(passwordChanges).toBe(1);
  await expect(page.getByRole("link", { name: "Log in", exact: true })).toBeVisible();
});
test("token-hash recovery opens the password form and strips query credentials", async ({
  page,
}) => {
  await page.route("**/api/auth/confirm", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      tokenHash: "fixture-recovery-token-hash",
      type: "recovery",
    });
    return route.fulfill({ json: { user } });
  });
  await page.goto(
    "/auth/confirm?token_hash=fixture-recovery-token-hash&type=recovery",
  );
  await expect(
    page.getByRole("heading", { name: "Choose a new password", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/confirm$/);
});

test("a reset link with 2-step login on asks for the code once, then opens the password form", async ({
  page,
}) => {
  let confirms = 0;
  let challenges = 0;
  await page.route("**/api/auth/confirm", (route) => {
    confirms++;
    return route.fulfill({ json: { user: { ...user, mfa: { enabled: true, verified: false }, mfaPending: true } } });
  });
  await page.route("**/api/auth/mfa/verify", (route) => {
    challenges++;
    return route.fulfill({ json: { user: { ...user, mfa: { enabled: true, verified: true }, mfaPending: false } } });
  });
  await page.goto("/auth/confirm?token_hash=fixture-recovery-token-hash&type=recovery");
  await page.getByLabel("6-digit code").fill("123456");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Choose a new password", exact: true }),
  ).toBeVisible();
  // The cached link answer must not send the person back to the 2-step screen.
  await page.waitForTimeout(300);
  await expect(page.getByRole("heading", { name: "2-step login" })).toHaveCount(0);
  expect(confirms).toBe(1);
  expect(challenges).toBe(1);
});

test("confirmation layout stays readable across phone, tablet and wide desktop", async ({ page }) => {
  await page.route("**/api/auth/confirm", (route) => route.fulfill({ json: { user } }));
  await page.goto("/auth/confirm#access_token=fixture-access&refresh_token=fixture-refresh&type=signup");
  await expect(page.getByRole("heading", { name: "You're verified", exact: true })).toBeVisible();
  for (const width of [320, 375, 768, 1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("link", { name: "Continue to Stayblz" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const card = await page.locator(".au-solo").boundingBox();
    if (width >= 1024) expect(card!.width).toBeGreaterThan(400);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "test-results/confirmation-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 375, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.locator(".au-emblem").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  await page.screenshot({ path: "test-results/confirmation-mobile.png", fullPage: true });
});
test("a new account's verified page leads to Finish your profile, which saves country and role", async ({ page }) => {
  const fresh = { ...user, displayName: "Mia Archer", profile: { firstName: "Mia", lastName: "Archer", country: "", racingRole: "" } };
  await page.route("**/api/auth/confirm", (route) => route.fulfill({ json: { user: fresh } }));
  let saved: Record<string, unknown> | null = null;
  await page.route("**/api/auth/profile", (route) => {
    saved = route.request().postDataJSON();
    return route.fulfill({ json: { user: { ...fresh, profile: { ...fresh.profile, country: "PH", racingRole: "trainer" } } } });
  });
  await page.goto("/auth/confirm?token_hash=fixture-signup-token-hash&type=email");
  await expect(page.getByRole("heading", { name: "You're verified", exact: true })).toBeVisible();
  await expect(page.getByText("Welcome to Stayblz, Mia.")).toBeVisible();
  await page.getByRole("link", { name: "Finish your profile" }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { name: "Finish your profile, Mia" })).toBeVisible();
  await page.getByRole("combobox", { name: "Country", exact: true }).selectOption("PH");
  await page.getByRole("combobox", { name: "Your main role in racing", exact: true }).selectOption("trainer");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: "Get Stayblz on this device" })).toBeVisible();
  expect(saved).toMatchObject({ firstName: "Mia", lastName: "Archer", country: "PH", racingRole: "trainer" });
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.getByRole("button", { name: "Go to Stayblz" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
test("member profile persists through the API with shared stable navigation", async ({
  page,
}) => {
  const member = {
    ...user,
    displayName: "Mia Archer",
    profile: { ...user.profile, firstName: "Mia", lastName: "Archer" },
  };
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: member } }),
  );
  let profileBody: unknown;
  await page.route("**/api/auth/profile", (route) => {
    profileBody = route.request().postDataJSON();
    return route.fulfill({
      json: {
        user: {
          ...member,
          displayName: "Updated Archer",
          profile: { ...member.profile, firstName: "Updated" },
        },
      },
    });
  });
  await page.goto("/account");
  await expect(
    page.getByRole("heading", { name: "Profile", exact: true }),
  ).toBeVisible();
  // "My horses" is in the side menu and, since the boss's account tabs change, in Account sections too.
  await expect(
    page.getByRole("navigation", { name: "Account sections" }).getByRole("link", { name: "My horses", exact: true }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: /^First name/ }).fill("Updated");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Profile saved.");
  expect(profileBody).toMatchObject({ firstName: "Updated", lastName: "Archer" });
  expect(profileBody).not.toHaveProperty("role");
});

test("a late reply cannot replace a newly selected leaders category", async ({
  page,
}) => {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user } }),
  );
  await page.route("**/api/public/racing/leaders**", async (route) => {
    const role = new URL(route.request().url()).searchParams.get("role");
    const row = (name: string) => ({ id: "00000000-0000-4000-8000-00000000000" + (role === "jockey" ? "1" : "2"), name, starts: 4, wins: 2, places: 1, shows: 0, earnings: 1000 });
    if (role === "jockey") {
      await new Promise((resolve) => setTimeout(resolve, 350));
      return route.fulfill({ json: { leaders: [row("Late jockey response")] } });
    }
    return route.fulfill({ json: { leaders: [row("Current trainer")] } });
  });
  await page.goto("/statistics");
  await page.getByRole("button", { name: "Trainers", exact: true }).click();
  await expect(page.getByRole("link", { name: "Current trainer", exact: true })).toBeVisible();
  await page.waitForTimeout(450);
  await expect(page.getByText("Late jockey response")).toHaveCount(0);
});
test("malformed full-view data shows an error instead of crashing", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user } }),
  );
  await page.route("**/api/racing/published/**", (route) =>
    route.fulfill({ json: { records: null, nextOffset: null } }),
  );
  await page.goto("/racing-records/racecards");
  await expect(page.getByRole("alert")).toContainText(
    "records response was invalid",
  );
  expect(errors).toEqual([]);
});
test("failed logout reports the error and does not pretend the cookie session ended", async ({
  page,
}) => {
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user } }),
  );
  await page.route("**/api/auth/logout", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Sign-out could not be confirmed." },
    }),
  );
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  // Logging out always asks first; "Stay signed in" keeps you here.
  const sure = page.getByRole("alertdialog", { name: "Log out of Stayblz?" });
  await sure.getByRole("button", { name: "Stay signed in" }).click();
  await expect(sure).toHaveCount(0);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await sure.getByRole("button", { name: "Log out", exact: true }).click();
  // The dashboard's own panels can show load notices (also role="alert"); look for the sign-out one.
  await expect(page.getByRole("alert").filter({ hasText: "Sign-out could not be confirmed." })).toHaveText(
    "Sign-out could not be confirmed.",
  );
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.route("**/api/auth/logout", (route) =>
    route.fulfill({ json: { ok: true } }),
  );
  // What the dashboard keeps for this person must not wait here for the next one on the same computer.
  await page.evaluate(() => {
    sessionStorage.setItem("stayblz.load.overview-horses", '{"horses":[]}');
    localStorage.setItem("stayblz.signature", "data:image/png;base64,AA==");
  });
  await page.getByRole("button", { name: "Log out", exact: true }).first().click();
  await sure.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Log in", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => [
      Object.keys(sessionStorage).filter((key) => key.startsWith("stayblz.load.")).length,
      localStorage.getItem("stayblz.signature"),
    ]),
  ).toEqual([0, null]);
});

test("unauthorized email keeps the signup draft and never shows a sent-email screen", async ({ page }) => {
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "email_address_not_authorized", error: "Use an authorized organization email address for this test." },
    }),
  );
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("authorized organization email");
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Email address", { exact: true })).toHaveValue("member@example.test");
});
test("sending the link again uses Retry-After, clears old success text and leaves log in available", async ({ page }) => {
  await page.clock.install();
  let resendCalls = 0;
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({ status: 202, json: { requiresVerification: true, message: "We sent a verification link." } }),
  );
  await page.route("**/api/auth/resend", (route) => {
    resendCalls++;
    return route.fulfill({
      status: 429,
      headers: { "Retry-After": "120" },
      json: { code: "over_email_send_rate_limit", retryAfterSeconds: 60, error: "The email sending limit was reached. Please wait." },
    });
  });
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.getByRole("button", { name: "Send a new link", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("email sending limit");
  await expect(page.locator(".au-msg.is-ok")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Send again in 1[12][0-9]s/ })).toBeDisabled();
  expect(resendCalls).toBe(1);
  await page.getByRole("button", { name: "Back to log in" }).click();
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeEnabled();
  await page.clock.fastForward(121000);
  expect(resendCalls).toBe(1);
});
test("logging in before verifying shows Check your inbox for that email, and sends a new link to it", async ({ page }) => {
  let recipient = "";
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      status: 403,
      json: { code: "email_not_confirmed", error: "Verify your email before logging in. Open the link in the email we sent you, or send a new one." },
    }),
  );
  await page.route("**/api/auth/resend", (route) => {
    recipient = route.request().postDataJSON().email;
    return route.fulfill({ status: 202, json: { message: "If the address can receive this request, an email will arrive shortly." } });
  });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("other@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Verify your email first", exact: true })).toBeVisible();
  await expect(page.locator(".au-inbox")).toContainText("other@example.test");
  await page.getByRole("button", { name: "Send a new link", exact: true }).click();
  await expect.poll(() => recipient).toBe("other@example.test");
  await expect(page.getByRole("status").filter({ hasText: "Sent." })).toBeVisible();
});
test("reset email delivery errors are shown without a false success message", async ({
  page,
}) => {
  await page.route("**/api/auth/forgot-password", (route) =>
    route.fulfill({
      status: 403,
      json: {
        code: "email_address_not_authorized",
        error: "Use an authorized organization email address for this test.",
      },
    }),
  );
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Forgot password?", exact: true })
    .click();
  await page
    .getByLabel("Email address", { exact: true })
    .fill("member@example.test");
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "authorized organization email",
  );
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toHaveCount(0);
});
test("expired provider redirects show a safe error and strip URL details without a confirmation request", async ({
  page,
}) => {
  let confirmations = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/auth/confirm")) confirmations++;
  });
  await page.goto(
    "/#error=access_denied&error_code=otp_expired&error_description=do-not-display-this-detail",
  );
  await expect(page.getByRole("alert")).toContainText(
    "expired or was already used",
  );
  await expect(page).toHaveURL(/\/auth\/confirm$/);
  expect(confirmations).toBe(0);
  await expect(page.getByText("do-not-display-this-detail")).toHaveCount(0);
});

test("provider query error without a code opens a safe confirmation error", async ({
  page,
}) => {
  let confirmations = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/auth/confirm")
      confirmations++;
  });
  await page.goto(
    "/?error=access_denied&error_description=private-provider-detail",
  );
  await expect(page.getByRole("alert")).toContainText(
    "email link could not be verified",
  );
  await expect(page).toHaveURL(/\/auth\/confirm$/);
  await expect(page.getByText("private-provider-detail")).toHaveCount(0);
  expect(confirmations).toBe(0);
});

test("email cooldown honors an HTTP-date Retry-After header", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-11-01T00:00:00Z") });
  await page.route("**/api/auth/forgot-password", (route) =>
    route.fulfill({
      status: 429,
      headers: { "Retry-After": "Sun, 01 Nov 2026 00:03:00 GMT" },
      json: { error: "Please wait before requesting another email." },
    }),
  );
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Forgot password?", exact: true })
    .click();
  await page
    .getByLabel("Email address", { exact: true })
    .fill("member@example.test");
  await page
    .getByRole("button", { name: "Send reset link", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /Try again in 1[78][0-9]s/ }),
  ).toBeDisabled();
  await page.clock.fastForward(181000);
  await expect(
    page.getByRole("button", { name: "Send reset link", exact: true }),
  ).toBeEnabled();
});

test("Back to log in leaves the inbox and password reset screens; a reset sends a link", async ({ page }) => {
  let resetFor = "";
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({ status: 202, json: { requiresVerification: true, message: "Check your email." } }),
  );
  await page.route("**/api/auth/forgot-password", (route) => {
    resetFor = route.request().postDataJSON().email;
    return route.fulfill({ status: 202, json: { message: "If the address can receive this request, an email will arrive shortly." } });
  });
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to log in" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back", exact: true })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("member@example.test");
  await page.getByRole("button", { name: "Forgot password?", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  // The email typed on log in is carried over.
  await expect(page.getByLabel("Email address", { exact: true })).toHaveValue("member@example.test");
  await page.getByRole("button", { name: "Send reset link", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toBeVisible();
  await expect(page.locator(".au-inbox")).toContainText("a link to choose a new password");
  expect(resetFor).toBe("member@example.test");
  await page.getByRole("button", { name: "Back to log in" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back", exact: true })).toBeVisible();
});

test("late signup response cannot replace log in after switching tabs", async ({ page }) => {
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  await page.route("**/api/auth/signup", async (route) => {
    started = true;
    await waiting;
    await route.fulfill({ status: 202, json: { requiresVerification: true, message: "Check your email." } });
  });
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect.poll(() => started).toBe(true);
  await page.getByRole("tab", { name: "Log in" }).click();
  const response = page.waitForResponse("**/api/auth/signup");
  release();
  await response;
  await expect(page.getByRole("heading", { name: "Welcome back", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeEnabled();
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toHaveCount(0);
});

test.beforeEach(async ({ page }) => {
  await mockWorkspace(page);
});


test("sign-up has separate Show controls for both passwords and a live password checklist", async ({ page }) => {
  await page.goto("/signup");
  const password = page.getByLabel("Password", { exact: true });
  const confirmation = page.getByLabel("Confirm password", { exact: true });
  await password.fill("VisibleTestPassword123");
  await confirmation.fill("VisibleTestPassword123");
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(confirmation).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show confirm password", exact: true }).click();
  await expect(confirmation).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("VisibleTestPassword123");
  await expect(confirmation).toHaveValue("VisibleTestPassword123");
  await expect(page.locator(".au-rules li.is-ok")).toHaveCount(4);
  await password.fill("short");
  await expect(page.locator(".au-rules li.is-ok")).toHaveCount(1);
});

test("password setup and recovery reveal each field without submitting the form", async ({ page }) => {
  await page.route("**/api/auth/confirm", route => route.fulfill({ json: { user } }));
  let saves = 0;
  await page.route("**/api/auth/password", route => {
    saves++;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/auth/confirm?recovery=1#access_token=fixture-access&refresh_token=fixture-refresh&type=recovery");
  const password = page.getByLabel("New password", { exact: true });
  const confirmation = page.getByLabel("Confirm password", { exact: true });
  await password.fill("NewTestOnlyPassword123");
  await confirmation.fill("DifferentPassword123");
  await page.getByRole("button", { name: "Show new password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(confirmation).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show confirm password", exact: true }).click();
  await expect(confirmation).toHaveAttribute("type", "text");
  expect(saves).toBe(0);
  await page.getByRole("button", { name: "Save password", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Passwords do not match.");
  expect(saves).toBe(0);
  // Sending the form hides both passwords again (they aren't left on screen).
  await expect(password).toHaveAttribute("type", "password");
  await expect(confirmation).toHaveAttribute("type", "password");
  await confirmation.fill("NewTestOnlyPassword123");
  await page.getByRole("button", { name: "Save password", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Password saved", exact: true })).toBeVisible();
  expect(saves).toBe(1);
});


test("password Show controls stay usable on phones and desktop in both themes", async ({ page }) => {
  await page.route("**/api/auth/confirm", route => route.fulfill({ json: { user } }));
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    for (const path of ["/signup", "/auth/confirm?recovery=1#access_token=fixture-access&refresh_token=fixture-refresh&type=recovery"]) {
      await page.goto(path);
      for (const theme of ["light", "dark"]) {
        await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
        const toggle = page.getByRole("button", { name: "Show confirm password", exact: true });
        await toggle.click();
        const hide = page.getByRole("button", { name: "Hide confirm password", exact: true });
        await expect(hide).toHaveAttribute("aria-pressed", "true");
        const box = await hide.boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await hide.click();
      }
    }
  }
  await page.setViewportSize({ width: 375, height: 950 });
  await page.goto("/signup");
  await page.getByRole("button", { name: "Show confirm password", exact: true }).click();
  await page.screenshot({ path: "test-results/signup-password-mobile.png", fullPage: true });
  await page.goto("/auth/confirm?recovery=1#access_token=fixture-access&refresh_token=fixture-refresh&type=recovery");
  await page.getByRole("button", { name: "Show new password", exact: true }).click();
  await page.screenshot({ path: "test-results/reset-password-mobile.png", fullPage: true });
});

// QA's "HTTP 401 auth error" (2026-12-10): the start-up check used to be GET /api/auth/me → 401 → refresh, a red
// error in the console on every visit. Now one POST /api/auth/session answers {user: null} or renews by itself.
test("a signed-out visit asks once and never gets a 401", async ({ page }) => {
  const asked: string[] = [];
  const refused: string[] = [];
  page.on("response", (r) => r.status() === 401 && refused.push(new URL(r.url()).pathname));
  await page.route("**/api/auth/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    asked.push(path);
    if (path === "/api/auth/session") return route.fulfill({ json: { user: null } });
    // Public sign-in options. Off, so the card does not add a button. Not a session check.
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.route("**/api/features", (route) => route.fulfill({ json: { googleSignIn: false, passkeys: false } }));
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.waitForTimeout(400);
  // The session check only (StrictMode may ask it twice): no /me, no refresh, no missing providers route.
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.every((p) => p === "/api/auth/session")).toBe(true);
  expect(refused.filter((p) => p.startsWith("/api/auth/"))).toEqual([]);
});

test("a returning member is let in by the session check, and the pass is renewed before it runs out", async ({ page }) => {
  const asked: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
  // Everything else is signed in too: a 401 from another route also renews the pass, and only the keeper is counted here.
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/auth/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    asked.push(path);
    // 301 s left: the keeper renews 5 minutes early, so about a second from now.
    if (path === "/api/auth/session") return route.fulfill({ json: { user, passSeconds: 301 } });
    if (path === "/api/auth/refresh") return route.fulfill({ json: { user } });
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect.poll(() => asked.filter((p) => p === "/api/auth/refresh").length, { timeout: 8000 }).toBe(1);
  expect(asked).not.toContain("/api/auth/me");
  // Renewed: the next one is about an hour away, not straight after.
  const ends = await page.evaluate(() => Number(localStorage.getItem("stayblz.pass")));
  expect(ends - Date.now()).toBeGreaterThan(50 * 60_000);
});

// The password "Show" bug (2026-12-10): a shown password is a plain text box, and phones capitalised/"corrected"
// it ("secret" → "Secret"), so the log in failed; Microsoft Edge also drew its own eye next to our button.
test("Show password keeps the typing exactly as typed and hides again when the form is sent", async ({ page }) => {
  await page.route("**/api/auth/login", (route) => route.fulfill({ status: 401, json: { error: "Incorrect email or password." } }));
  await page.goto("/login");
  const box = page.getByLabel("Password", { exact: true });
  await expect(box).toHaveAttribute("type", "password");
  for (const [name, value] of [["autocapitalize", "none"], ["autocorrect", "off"], ["spellcheck", "false"]])
    await expect(box).toHaveAttribute(name, value);
  await page.getByLabel("Email", { exact: true }).fill("member@example.test");
  await box.fill("secret password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(box).toHaveAttribute("type", "text");
  await expect(box).toHaveValue("secret password");
  await expect(page.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await expect(box).toHaveAttribute("type", "password");
  await expect(page.getByRole("button", { name: "Show password" })).toBeVisible();
});

test("the password box stays readable while typing, even after a public page loaded its older styles", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/faq");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  // Same tab, no reload: the FAQ page's stylesheet stays on the page, as it does for a real visitor.
  await page.evaluate(() => {
    history.pushState({}, "", "/login");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  const box = page.getByLabel("Password", { exact: true });
  await box.click();
  await box.pressSequentially("Secret123!");
  const look = await box.evaluate((el) => {
    const style = getComputedStyle(el);
    return { background: style.backgroundColor, color: style.color };
  });
  expect(look.background).not.toBe("rgb(27, 48, 35)"); // the retired dark-green focus colour
  expect(look.color).toBe("rgb(11, 19, 36)");
});

test("sign-up rejects a fake name immediately and does not send the account request", async ({ page }) => {
  let posts = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/auth/signup")) posts++;
  });
  await page.goto("/signup");
  await page.getByLabel("First name", { exact: true }).fill("Hip");
  await page.getByLabel("Last name", { exact: true }).fill("Check");
  await page.getByLabel("Email address", { exact: true }).fill("member@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByLabel("Confirm password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }).check();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Please enter your real first and last name.");
  expect(posts).toBe(0);
  await expect(page.getByRole("heading", { name: "Check your inbox", exact: true })).toHaveCount(0);
});

test("a signup 400 INVALID_PERSON_NAME stays on the form as the real-name message", async ({ page }) => {
  await page.route("**/api/auth/signup", (route) =>
    route.fulfill({
      status: 400,
      json: { code: "INVALID_PERSON_NAME", error: "Blocked name Hip Check is not allowed." },
    }),
  );
  await page.goto("/signup");
  await fillSignup(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Please enter your real first and last name.");
  await expect(page.getByText("Blocked name")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Create your account", exact: true })).toBeVisible();
});

test("profile save shows a fake-name error and a backend 400 without crashing", async ({ page }) => {
  const member = {
    ...user,
    displayName: "Mia Archer",
    profile: { ...user.profile, firstName: "Mia", lastName: "Archer" },
  };
  await page.route("**/api/auth/me", (route) => route.fulfill({ json: { user: member } }));
  let posts = 0;
  await page.route("**/api/auth/profile", (route) => {
    posts++;
    return route.fulfill({
      status: 400,
      json: { error: "Check your name, country, and racing role." },
    });
  });
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: /^First name/ }).fill("Hip");
  await page.getByRole("textbox", { name: /^Last name/ }).fill("Check");
  await expect(page.getByRole("alert")).toHaveText("Please enter your real first and last name.");
  await expect(page.getByRole("button", { name: "Save profile", exact: true })).toBeDisabled();
  expect(posts).toBe(0);
  await page.getByRole("textbox", { name: /^First name/ }).fill("Mia");
  await page.getByRole("textbox", { name: /^Last name/ }).fill("Archer");
  await page.getByRole("textbox", { name: /^Town or city/ }).fill("Lexington");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Check your name, country, and racing role.");
  expect(posts).toBe(1);
});
