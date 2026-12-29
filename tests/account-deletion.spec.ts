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
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const preview = {
  confirmPhrase: "DELETE",
  reauth: { password: true, recentSessionMinutes: 15 },
  subscriptions: [{ id: "sub-1", planId: "plus", status: "active" }],
  sharedStables: [{ id: "barn-1", name: "Shared Barn", successorRole: "manager" }],
  horsesKeptForOthers: [{ id: "horse-1", name: "Care Horse", reason: "in_care" }],
  blockers: [] as { code: string; message: string }[],
};

async function signedIn(
  page: Page,
  {
    accountDeletion = true,
    previewBody = preview,
    post,
    me = member,
    delayMs = 0,
  }: {
    accountDeletion?: boolean;
    previewBody?: typeof preview;
    post?: (body: { confirm?: string; password?: string }, headers: Record<string, string>) => { status: number; json: Record<string, unknown> };
    me?: typeof member & { passwordSetupRequired?: boolean; platformRole?: string; role?: string };
    delayMs?: number;
  } = {},
) {
  const posts: { body: { confirm?: string; password?: string }; key: string | undefined }[] = [];
  let closed = false;
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (closed && (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session"))
      return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: me } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/features") return route.fulfill({ json: { accountDeletion } });
    if (path === "/api/me/deletion" && req.method() === "GET") {
      if (!accountDeletion) return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      return route.fulfill({ json: previewBody });
    }
    if (path === "/api/me/deletion" && req.method() === "POST") {
      const body = req.postDataJSON() as { confirm?: string; password?: string };
      posts.push({ body, key: req.headers()["idempotency-key"] });
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      const answer = post?.(body, req.headers()) ?? {
        status: 200,
        json: { ok: true, deleted: true, alreadyDeleted: false, transferredStables: [], transferredHorses: [], keptHorses: [] },
      };
      if (answer.status === 200) closed = true;
      return route.fulfill({ status: answer.status, json: answer.json });
    }
    if (path === "/api/auth/logout") return route.fulfill({ json: { ok: true } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  return posts;
}

test("delete account stays hidden when the flag is off", async ({ page }) => {
  await signedIn(page, { accountDeletion: false });
  await page.goto("/account/security");
  await expect(page.getByRole("heading", { name: "Security", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delete account" })).toHaveCount(0);
  await page.goto("/account");
  await expect(page.locator(".acct-related").getByRole("link", { name: "Delete account" })).toHaveAttribute("href", "/delete-account");
});

test("account settings show the preview, confirm phrase, and password", async ({ page }) => {
  await signedIn(page);
  await page.goto("/account");
  await expect(page.locator(".acct-related").getByRole("link", { name: "Delete account" })).toHaveAttribute("href", "/account/delete");
  await page.goto("/account/delete");
  await expect(page.getByRole("heading", { name: "Delete account", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "What will be deleted" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What is kept" })).toBeVisible();
  await expect(page.getByText("Shared Barn passes to a remaining manager")).toBeVisible();
  await expect(page.getByText("Care Horse is in someone else's care")).toBeVisible();
  await expect(page.getByText("canceled immediately")).toBeVisible();
  const submit = page.getByRole("button", { name: "Delete account" });
  await expect(submit).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await expect(submit).toBeEnabled();
  await page.getByRole("textbox", { name: "Current password" }).fill("CorrectHorse1");
});

test("successful deletion signs the member out and ignores a second submit", async ({ page }) => {
  const posts = await signedIn(page, { delayMs: 400 });
  await page.goto("/account/delete");
  await expect(page.getByLabel("Type DELETE to confirm")).toBeVisible();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("textbox", { name: "Current password" }).fill("CorrectHorse1");
  const submit = page.getByRole("button", { name: "Delete account" });
  await submit.click();
  await submit.click({ timeout: 500 }).catch(() => undefined);
  await expect(page.getByRole("status")).toHaveText("Your Stayblz account has been deleted.");
  expect(posts).toHaveLength(1);
  expect(posts[0]?.key).toBeTruthy();
});

test("blockers, wrong password, and Google reauth errors stay on the page", async ({ page }) => {
  await signedIn(page, {
    previewBody: {
      ...preview,
      blockers: [{ code: "payment_in_progress", message: "A payment is still going through. Wait for it to finish, then delete the account." }],
    },
  });
  await page.goto("/account/delete");
  await expect(page.getByRole("heading", { name: "Deletion is blocked" })).toBeVisible();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await expect(page.getByRole("button", { name: "Delete account" })).toBeDisabled();

  await signedIn(page, {
    post: () => ({ status: 401, json: { error: "Enter the current password for this account.", code: "reauth_failed" } }),
  });
  await page.goto("/account/security");
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("textbox", { name: "Current password" }).fill("wrong-password");
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("alert")).toContainText("current password");

  await signedIn(page, {
    me: { ...member, passwordSetupRequired: true },
    post: () => ({
      status: 401,
      json: { error: "Enter your password, or sign in again and delete the account within 15 minutes.", code: "reauth_required" },
    }),
  });
  await page.goto("/account/delete");
  await expect(page.getByText("Google sign-in or a passkey")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in again to confirm" })).toBeVisible();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByRole("alert")).toContainText("sign in again");
});

test("public deletion, privacy, and terms follow the flag", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh")
      return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    if (path === "/api/features") return route.fulfill({ json: { accountDeletion: true } });
    if (path === "/api/public/racing-overview")
      return route.fulfill({
        json: {
          sections: { racecards: [], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] },
          fetchedAt: "2026-11-10T00:00:00Z",
        },
      });
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
  await page.goto("/delete-account");
  await expect(page.getByRole("heading", { name: "How to delete your account" })).toBeVisible();
  await expect(page.getByText("type DELETE", { exact: false })).toBeVisible();
  await expect(page.getByText("within 30 days")).toHaveCount(0);
  await page.goto("/privacy");
  await expect(page.getByText("open Account, then Delete account", { exact: false })).toBeVisible();
  await page.goto("/terms");
  await expect(page.getByText("open Account, then Delete account", { exact: false })).toBeVisible();
});
