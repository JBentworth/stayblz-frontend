import { expect, test, type Page } from "@playwright/test";
import { TERMS_VERSION } from "../src/content/legal";

/** The button names what this computer has: Windows Hello, Touch ID, or plain "this device" on Linux. */
const DEVICE = /^Sign in with (this device|Windows Hello|Touch ID)$/;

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
  await page.route("**/api/features", (route) => route.fulfill({ json: { googleSignIn: google, passkeys } }));
  if (google) {
    await page.route("**/api/auth/google/config", (route) =>
      route.fulfill({ json: { enabled: true, clientId: "1234567890-stayblz.apps.googleusercontent.com" } }),
    );
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(passkeyScript);
  await page.addInitScript(() => {
    const google = {
      accounts: {
        id: {
          initialize(config: { callback: (response: { credential?: string }) => void }) {
            (window as unknown as { __gis?: typeof config }).__gis = config;
          },
          renderButton(parent: HTMLElement) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "Continue with Google";
            button.style.minHeight = "48px";
            button.style.width = "100%";
            button.onclick = () => (window as unknown as { __gis?: { callback: (response: { credential?: string }) => void } }).__gis?.callback({ credential: "test-id-token" });
            parent.appendChild(button);
          },
        },
      },
    };
    (window as unknown as { google: typeof google }).google = google;
  });
  await page.route("**/api/**", (route) => route.fulfill({ status: 401, json: { error: "Not signed in." } }));
});

test("a missing features flag leaves email sign-in and does not call /api/auth/providers", async ({ page }) => {
  const paths: string[] = [];
  page.on("request", (request) => paths.push(new URL(request.url()).pathname));
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sign in with/ })).toHaveCount(0);
  await expect(page.getByRole("note")).toHaveCount(0);
  expect(paths).toContain("/api/features");
  expect(paths).not.toContain("/api/auth/providers");
});

test("Google and a passkey stay off when the API says so", async ({ page }) => {
  await providers(page, false, false);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sign in with/ })).toHaveCount(0);
});

test("Continue with Google posts the ID token and lands on returnTo", async ({ page }) => {
  await providers(page, true, false);
  let body: Record<string, unknown> | undefined;
  await page.route((url) => url.pathname === "/api/auth/google", async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ json: { user, created: false, googleLinked: true } });
  });
  await page.goto("/login?returnTo=/account");
  await page.getByRole("checkbox", { name: /Keep me signed in/ }).uncheck();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/account");
  expect(body).toMatchObject({ idToken: "test-id-token", remember: false });
  expect(body).not.toHaveProperty("url");
});

test("a Google client id that is not Google's is ignored", async ({ page }) => {
  await page.route("**/api/features", (route) => route.fulfill({ json: { googleSignIn: true, passkeys: false } }));
  await page.route("**/api/auth/google/config", (route) => route.fulfill({ json: { enabled: true, clientId: "not-a-google-client" } }));
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
});

test("Google unconfigured after a click hides the button", async ({ page }) => {
  await providers(page, true, false);
  await page.route((url) => url.pathname === "/api/auth/google", (route) =>
    route.fulfill({ status: 404, json: { code: "route_not_found", error: "Route not found." } }),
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
  await page.route((url) => url.pathname === "/api/auth/google", async (route) => {
    posts += 1;
    body = route.request().postDataJSON();
    await route.fulfill({ json: { user, created: true, googleLinked: true } });
  });
  await page.goto("/signup?ref=barn1&returnTo=/account");
  await expect(page.getByRole("button", { name: /Sign in with/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("alert")).toContainText("Terms of Service and Privacy Notice");
  expect(posts).toBe(0);
  await page.getByLabel("First name", { exact: true }).fill("Ada");
  await page.getByLabel("Last name", { exact: true }).fill("Lovelace");
  await page.getByRole("checkbox", { name: /I agree to the Terms of Service/ }).check();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/account");
  expect(body).toMatchObject({
    idToken: "test-id-token",
    acceptTerms: true,
    ageConfirmed: true,
    termsVersion: TERMS_VERSION,
    marketingOptIn: false,
    firstName: "Ada",
    lastName: "Lovelace",
    ref: "barn1",
    remember: true,
  });
});

test("a passkey signs in through the API and lands on returnTo", async ({ page }) => {
  await providers(page, true, true);
  await page.route("**/api/auth/passkeys/login/options", (route) =>
    route.fulfill({
      json: {
        options: { challenge: "AQIDBAUGBwg", timeout: 60000, rpId: "stayblz-app.com", userVerification: "required", allowCredentials: [] },
      },
    }),
  );
  let verified: Record<string, unknown> | undefined;
  await page.route("**/api/auth/passkeys/login/verify", async (route) => {
    verified = route.request().postDataJSON();
    await route.fulfill({ json: { user } });
  });
  await page.goto("/login?returnTo=/account");
  await expect(page.getByRole("button", { name: DEVICE })).toBeVisible();
  await page.getByRole("button", { name: DEVICE }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/account");
  expect(verified).toMatchObject({ remember: true });
  expect(verified).not.toHaveProperty("challengeId");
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
  await page.route("**/api/auth/passkeys/login/options", (route) =>
    route.fulfill({
      json: { options: { challenge: "AQIDBAUGBwg", rpId: "stayblz-app.com", userVerification: "required" } },
    }),
  );
  await page.goto("/login");
  await page.getByRole("button", { name: DEVICE }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Device sign-in isn't set up for Stayblz on this device yet. Sign in with your email once and we'll help you turn it on.",
  );
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeEnabled();
});

test.describe("iPhone home-screen Google sign-in", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
  });

  test("standalone mode sends Google sign-in to Safari and keeps Face ID", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { configurable: true, get: () => true });
    });
    await providers(page, true, true);
    await page.goto("/login");
    await expect(page.getByRole("note")).toHaveText("Google sign-in opens in Safari");
    const safari = page.getByRole("link", { name: "Open Stayblz in Safari" });
    await expect(safari).toHaveAttribute("href", "https://stayblz-app.com/login");
    await expect(safari).toHaveAttribute("target", "_blank");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sign in with Face ID" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  });
});

test("after email sign-in, an empty passkey list offers Face ID setup", async ({ page }) => {
  await providers(page, false, true);
  await page.route("**/api/auth/login", (route) => route.fulfill({ json: { user } }));
  await page.route((url) => url.pathname === "/api/auth/passkeys", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ json: { passkeys: [] } });
  });
  await page.goto("/login?returnTo=/account");
  await page.getByLabel("Email", { exact: true }).fill("member@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign in faster with this device" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Turn on this device" })).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/account");
});

test("Turn on Face ID after email sign-in saves this device", async ({ page }) => {
  await providers(page, false, true);
  await page.route("**/api/auth/login", (route) => route.fulfill({ json: { user } }));
  await page.route((url) => url.pathname === "/api/auth/passkeys", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ json: { passkeys: [] } });
  });
  await page.route((url) => url.pathname === "/api/auth/passkeys/register/options", (route) =>
    route.fulfill({
      json: {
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
  await page.route((url) => url.pathname === "/api/auth/passkeys/register/verify", (route) =>
    route.fulfill({
      json: { passkey: { id: "device-passkey", name: "This device", createdAt: "2027-01-01T00:00:00.000Z", lastUsedAt: null } },
    }),
  );
  await page.goto("/login?returnTo=/account");
  await page.getByLabel("Email", { exact: true }).fill("member@example.test");
  await page.getByLabel("Password", { exact: true }).fill("TestOnlyPassword123");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByRole("button", { name: "Turn on this device" }).click();
  await expect(page.getByText("This device is on. Next time, tap Sign in with this device.")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/account");
});

test.describe("iPhone Face ID setup copy", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
  });

  test("a missing Face ID passkey keeps email sign-in on the page", async ({ page }) => {
    await providers(page, false, true);
    await page.addInitScript(() => {
      navigator.credentials.get = async () => {
        throw new DOMException("no credential", "NotAllowedError");
      };
    });
    await page.route("**/api/auth/passkeys/login/options", (route) =>
      route.fulfill({
        json: { options: { challenge: "AQIDBAUGBwg", rpId: "stayblz-app.com", userVerification: "required" } },
      }),
    );
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in with Face ID" }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "Face ID isn't set up for Stayblz on this iPhone yet. Sign in with your email once and we'll help you turn it on.",
    );
    await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  });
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
      json: { passkeys: [{ id: "phone-1", name: "iPhone", createdAt: "2026-12-01T18:00:00.000Z", lastUsedAt: null }] },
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
    savedLabel = route.request().postDataJSON().name;
    await route.fulfill({
      json: { passkey: { id: "mac-1", name: savedLabel, createdAt: "2026-12-18T18:00:00.000Z", lastUsedAt: null } },
    });
  });
  let removed = "";
  await page.route(pathIs("/api/auth/passkeys/phone-1"), (route) => {
    removed = route.request().method();
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/account/security");
  await expect(page.getByRole("heading", { name: "Face ID / Touch ID sign-in" })).toBeVisible();
  await expect(page.getByText("No photo of your face is taken or stored.")).toBeVisible();
  await expect(page.getByText("iPhone")).toBeVisible();
  await page.getByRole("button", { name: "Turn on this device" }).click();
  await expect(page.getByRole("status")).toHaveText("This device is on. Next time, tap Sign in with this device.");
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
  await expect(page.getByRole("heading", { name: "Face ID / Touch ID sign-in" })).toBeVisible();
  await expect(page.getByText("Face ID sign-in isn't available on Stayblz yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Turn on/ })).toHaveCount(0);
});

test.describe("sign-in screen fit", () => {
  test("meets width, overflow, and tap size", async ({ page }) => {
    await providers(page, true, true);
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
      const google = await page.getByRole("button", { name: "Continue with Google" }).boundingBox();
      const passkey = await page.getByRole("button", { name: DEVICE }).boundingBox();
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
