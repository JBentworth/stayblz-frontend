import { expect, test, type Page } from "@playwright/test";
import { TERMS_VERSION } from "../src/content/legal";

const user = {
  id: "member-1",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan" },
};

const passkeyScript = () => {
  const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer;
  const assertion = () => ({
    type: "public-key",
    id: "device-passkey",
    rawId: bytes,
    authenticatorAttachment: "platform",
    response: {
      clientDataJSON: bytes,
      authenticatorData: bytes,
      signature: bytes,
      userHandle: null as ArrayBuffer | null,
    },
    getClientExtensionResults: () => ({}),
  });
  const registration = () => {
    const cred = assertion();
    (cred.response as { attestationObject?: ArrayBuffer; getTransports?: () => string[] }).attestationObject = bytes;
    (cred.response as { getTransports?: () => string[] }).getTransports = () => ["internal"];
    return cred;
  };
  const creds = { get: () => Promise.resolve(assertion()), create: () => Promise.resolve(registration()) };
  Object.defineProperty(Navigator.prototype, "credentials", { configurable: true, get: () => creds });
  class FakePublicKey {
    static isUserVerifyingPlatformAuthenticatorAvailable() {
      return Promise.resolve(true);
    }
  }
  Object.defineProperty(window, "PublicKeyCredential", { configurable: true, value: FakePublicKey });
};

async function providers(page: Page, google: boolean, passkeys: boolean) {
  await page.route("**/api/auth/providers", (route) => route.fulfill({ json: { google, passkeys } }));
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(passkeyScript);
  await page.route("**/api/**", (route) => route.fulfill({ status: 401, json: { error: "Not signed in." } }));
});

test("a missing providers route leaves email sign-in and hides Google and passkeys", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sign in with/ })).toHaveCount(0);
  await expect(page.getByRole("note")).toHaveCount(0);
});

test("Google and a passkey stay off when the API says so", async ({ page }) => {
  await providers(page, false, false);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sign in with/ })).toHaveCount(0);
});

test("Continue with Google keeps returnTo and only follows accounts.google.com", async ({ page }) => {
  await providers(page, true, false);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "stayblz.auth.returnTo") window.name = value;
      return original.call(this, key, value);
    };
  });
  let body: Record<string, unknown> | undefined;
  await page.route("**/api/auth/google/start", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { url: "https://accounts.google.com/o/oauth2/v2/auth?client_id=stayblz" } });
  });
  await page.route("https://accounts.google.com/**", (route) => route.fulfill({ contentType: "text/html", body: "google" }));
  await page.goto("/login?returnTo=/account");
  await page.getByRole("checkbox", { name: /Keep me signed in/ }).uncheck();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/https:\/\/accounts\.google\.com\//);
  expect(body).toMatchObject({ remember: false, returnTo: "/account" });
  expect(await page.evaluate(() => window.name)).toBe("/account");
});

test("a Google address that is not Google is refused", async ({ page }) => {
  await providers(page, true, false);
  await page.route("**/api/auth/google/start", (route) => route.fulfill({ json: { url: "https://evil.example/phish" } }));
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("alert")).toContainText("Google sign-in didn't start");
  await expect(page).toHaveURL(/\/login$/);
});

test("Google unconfigured after a click hides the button", async ({ page }) => {
  await providers(page, true, false);
  await page.route("**/api/auth/google/start", (route) =>
    route.fulfill({ status: 503, json: { code: "google_unconfigured", error: "Google sign-in is not available." } }),
  );
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("alert")).toHaveText("Google sign-in isn't available right now.");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeEnabled();
});

test("a cancelled Google return explains it and keeps returnTo", async ({ page }) => {
  await page.goto("/login?returnTo=/account&google=error&reason=access_denied");
  await expect(page.getByRole("alert")).toHaveText("Google sign-in was cancelled.");
  await expect(page).toHaveURL(/\/login\?returnTo=%2Faccount$/);
});

test("sign-up asks for the agreement before Google and then sends it", async ({ page }) => {
  await providers(page, true, true);
  let posts = 0;
  let body: Record<string, unknown> | undefined;
  await page.route("**/api/auth/google/start", async (route) => {
    posts += 1;
    body = route.request().postDataJSON();
    await route.fulfill({ json: { url: "https://accounts.google.com/o/oauth2/v2/auth?client_id=stayblz" } });
  });
  await page.route("https://accounts.google.com/**", (route) => route.fulfill({ contentType: "text/html", body: "google" }));
  await page.goto("/signup?ref=barn1&returnTo=/account");
  await expect(page.getByRole("button", { name: /Sign in with/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("alert")).toContainText("Terms of Use and Privacy Notice");
  expect(posts).toBe(0);
  await page.getByRole("checkbox", { name: /I agree to the Terms of Use/ }).check();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/https:\/\/accounts\.google\.com\//);
  expect(body).toMatchObject({
    acceptTerms: true,
    ageConfirmed: true,
    termsVersion: TERMS_VERSION,
    marketingOptIn: false,
    ref: "barn1",
    returnTo: "/account",
    remember: true,
  });
});

test("a passkey signs in through the API and lands on returnTo", async ({ page }) => {
  await providers(page, true, true);
  await page.route("**/api/auth/passkeys/options", (route) =>
    route.fulfill({
      json: {
        challengeId: "challenge-1",
        options: { challenge: "AQIDBAUGBwg", timeout: 60000, rpId: "stayblz-app.com", userVerification: "required", allowCredentials: [] },
      },
    }),
  );
  let verified: Record<string, unknown> | undefined;
  await page.route("**/api/auth/passkeys/verify", async (route) => {
    verified = route.request().postDataJSON();
    await route.fulfill({ json: { user } });
  });
  await page.goto("/login?returnTo=/account");
  await expect(page.getByRole("button", { name: "Sign in with this device" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in with this device" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/account");
  expect(verified).toMatchObject({ challengeId: "challenge-1", remember: true });
  expect(verified?.credential).toMatchObject({ id: "device-passkey", type: "public-key" });
});

test("email and password still signs in while Google and passkeys are offered", async ({ page }) => {
  await providers(page, true, true);
  let loginBody: Record<string, unknown> | undefined;
  await page.route("**/api/auth/login", async (route) => {
    loginBody = route.request().postDataJSON();
    await route.fulfill({ json: { user } });
  });
  await page.goto("/login?returnTo=/account");
  await page.getByLabel("Email", { exact: true }).fill("member@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/account");
  expect(loginBody).toMatchObject({ username: "member@example.test", password: "TestOnlyPassword123", remember: true });
});

test("cancelling the device prompt stays on the form", async ({ page }) => {
  await providers(page, false, true);
  await page.addInitScript(() => {
    navigator.credentials.get = async () => {
      throw new DOMException("cancelled", "NotAllowedError");
    };
  });
  await page.route("**/api/auth/passkeys/options", (route) =>
    route.fulfill({
      json: { challengeId: "challenge-1", options: { challenge: "AQIDBAUGBwg", rpId: "stayblz-app.com", userVerification: "required" } },
    }),
  );
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in with this device" }).click();
  await expect(page.getByRole("alert")).toHaveText("Device sign-in was cancelled.");
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeEnabled();
});

test("a browser without passkeys says so", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "PublicKeyCredential", { configurable: true, value: undefined });
  });
  await providers(page, false, true);
  await page.goto("/login");
  await expect(page.getByRole("note")).toHaveText("This browser can't use Face ID, a fingerprint, or a device passkey.");
  await expect(page.getByRole("button", { name: /Sign in with/ })).toHaveCount(0);
});

const pathIs = (path: string) => (url: URL) => url.pathname === path;

test("security can add and remove a passkey", async ({ page }) => {
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user } }));
  await page.route(pathIs("/api/auth/passkeys"), (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({
      json: { passkeys: [{ id: "phone-1", label: "iPhone", createdAt: "2026-12-01T18:00:00.000Z", lastUsedAt: null }] },
    });
  });
  await page.route(pathIs("/api/auth/passkeys/register/options"), (route) =>
    route.fulfill({
      json: {
        challengeId: "register-1",
        options: {
          challenge: "AQIDBAUGBwg",
          rp: { name: "Stayblz", id: "stayblz-app.com" },
          user: { id: "AQIDBAUGBwg", name: user.email, displayName: user.displayName },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          timeout: 60000,
          excludeCredentials: [],
        },
      },
    }),
  );
  let savedLabel = "";
  await page.route(pathIs("/api/auth/passkeys/register/verify"), async (route) => {
    savedLabel = route.request().postDataJSON().label;
    await route.fulfill({
      json: { passkey: { id: "mac-1", label: savedLabel, createdAt: "2026-12-18T18:00:00.000Z", lastUsedAt: null } },
    });
  });
  let removed = "";
  await page.route(pathIs("/api/auth/passkeys/phone-1"), (route) => {
    removed = route.request().method();
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/account/security");
  await expect(page.getByRole("heading", { name: "Device sign-in" })).toBeVisible();
  await expect(page.getByText("No photo of your face is taken or stored.")).toBeVisible();
  await expect(page.getByText("iPhone")).toBeVisible();
  await page.getByRole("button", { name: "Add this device" }).click();
  await expect(page.getByRole("status")).toHaveText("This device can sign you in now.");
  expect(savedLabel.length).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Remove iPhone" }).click();
  await page.getByRole("alertdialog", { name: "Remove iPhone?" }).getByRole("button", { name: "Remove", exact: true }).click();
  await expect.poll(() => removed).toBe("DELETE");
  await expect(page.getByText("iPhone", { exact: true })).toHaveCount(0);
});

test("device sign-in stays honest when the account route is missing", async ({ page }) => {
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user } }));
  await page.route(pathIs("/api/auth/passkeys"), (route) => route.fulfill({ status: 404, json: { code: "passkeys_unconfigured", error: "Passkeys are not available." } }));
  await page.goto("/account/security");
  await expect(page.getByRole("heading", { name: "Device sign-in" })).toBeVisible();
  await expect(page.getByText("Device sign-in isn't available on Stayblz yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add this device" })).toHaveCount(0);
});

test.describe("sign-in screen fit", () => {
  test("meets width, overflow, and tap size", async ({ page }) => {
    await providers(page, true, true);
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
      const google = await page.getByRole("button", { name: "Continue with Google" }).boundingBox();
      const passkey = await page.getByRole("button", { name: "Sign in with this device" }).boundingBox();
      const login = await page.getByRole("button", { name: "Log in", exact: true }).boundingBox();
      expect(google?.height).toBeGreaterThanOrEqual(44);
      expect(passkey?.height).toBeGreaterThanOrEqual(44);
      expect(login?.height).toBeGreaterThanOrEqual(44);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    }
  });
});

async function shot(page: Page, theme: "light" | "dark", width: number, name: string) {
  await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
  await page.evaluate((next) => {
    localStorage.setItem("stayblz.theme", next);
    document.documentElement.dataset.theme = next;
  }, theme);
  await page.screenshot({ path: `test-results/${name}.png`, fullPage: true });
}

test.describe("mobile sign-in shots", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
  });
  test("light and dark", async ({ page }) => {
    await providers(page, true, true);
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Sign in with Face ID" })).toBeVisible();
    await shot(page, "light", 390, "signin-light-390");
    await shot(page, "dark", 390, "signin-dark-390");
  });
});

test.describe("desktop sign-in shots", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    viewport: { width: 1440, height: 1000 },
  });
  test("light and dark", async ({ page }) => {
    await providers(page, true, true);
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Sign in with Touch ID" })).toBeVisible();
    await shot(page, "light", 1440, "signin-light-1440");
    await shot(page, "dark", 1440, "signin-dark-1440");
    await page.setViewportSize({ width: 1280, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
