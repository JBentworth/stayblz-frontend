import { expect, test, type Locator, type Page, type Route } from "@playwright/test";

const stable = "stable-canales";
const shots = "/opt/cursor/artifacts";

const ada = {
  id: "ada",
  name: "Ada Owner",
  email: "ada@example.test",
  phone: "(859) 555-0142",
  company: "Ada Partners",
  notes: "",
  archived: false,
  owed: 0,
  stayblzMember: { id: "user-ada", name: "Ada Owner", profilePath: "/community/people/user-ada" },
};
const ben = {
  id: "ben",
  name: "Ben Client",
  email: "ben@example.test",
  phone: "(859) 555-0199",
  company: "",
  notes: "",
  archived: false,
  owed: 12000,
  stayblzInvite: { status: "pending", invitedAt: "2026-12-01T18:00:00Z" },
};
const cara = {
  id: "cara",
  name: "Cara New",
  email: "cara@example.test",
  phone: "(859) 555-0177",
  company: "New Bloodstock",
  notes: "",
  archived: false,
};

async function signedIn(page: Page, handle: (path: string, route: Route) => Promise<boolean> | boolean) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const calls: { method: string; path: string; body: unknown }[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    let body: unknown = null;
    if (req.method() !== "GET") {
      try {
        body = req.postDataJSON();
      } catch {
        body = req.postData();
      }
    }
    calls.push({ method: req.method(), path, body });
    if (await handle(path, route)) return;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    }
    if (path === "/api/workspaces") {
      return route.fulfill({ json: { stables: [{ id: stable, name: "Canales Racing Stayblz", role: "owner" }] } });
    }
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: { stableName: "Canales Racing Stayblz", role: "owner" } });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [ada, ben, cara] } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    return route.fulfill({ status: 403, json: { error: "Private" } });
  });
  return calls;
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function tapBox(locator: Locator, name: string) {
  const box = await locator.boundingBox();
  expect(box, name).toBeTruthy();
  expect(box!.height, name).toBeGreaterThanOrEqual(44);
  expect(box!.width, name).toBeGreaterThanOrEqual(44);
}

test("Barn office clients: member badge, message, and invite stay inside every width", async ({ page }) => {
  const calls = await signedIn(page, (path, route) => {
    if (path === "/api/messages/people/user-ada/chat" && route.request().method() === "POST") {
      return route.fulfill({ json: { conversation: { id: "conv-ada" } } }), true;
    }
    if (path === "/api/workspace/billing/clients/cara/invite" && route.request().method() === "POST") {
      return route.fulfill({
        json: { url: "https://stayblz.test/invite/client/cara-token-01", status: "pending", invitedAt: "2026-12-17T18:00:00Z" },
      }), true;
    }
    return false;
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workspace/billing/clients");
  await expect(page.getByRole("heading", { name: "Barn office", level: 1 })).toBeVisible();
  await expect(page.locator(".bl-head .bl-kicker")).toHaveText("CANALES RACING STAYBLZ · BILLING");
  await expect(page.locator(".bl-head .bl-kicker")).toHaveCSS("color", "rgb(91, 103, 101)"); // --gx-muted, second edition (2026-12-22)
  const invoice = page.getByRole("link", { name: "New invoice" }).first();
  expect(await invoice.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("gradient");
  const neu = page.getByRole("button", { name: "New client" });
  expect(await neu.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe("none");
  expect(await neu.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgb(10, 127, 94)");

  const member = page.getByRole("listitem").filter({ hasText: "Ada Owner" });
  await expect(member.getByRole("link", { name: "Stayblz member" })).toHaveAttribute("href", "/community/people/user-ada");
  await expect(member.getByRole("button", { name: "Message" })).toBeVisible();
  await expect(member.getByRole("button", { name: "Invite to Stayblz" })).toHaveCount(0);
  const pending = page.getByRole("listitem").filter({ hasText: "Ben Client" });
  await expect(pending.getByRole("button", { name: /Invited/ })).toContainText("Dec 1, 2026");
  await expect(pending.getByRole("button", { name: "Invite to Stayblz" })).toBeVisible();
  const fresh = page.getByRole("listitem").filter({ hasText: "Cara New" });
  await expect(fresh.getByRole("button", { name: "Invite to Stayblz" })).toBeVisible();
  expect(calls.filter((call) => call.path.endsWith("/invite"))).toHaveLength(0);

  await tapBox(member.getByRole("button", { name: "Message" }), "Message");
  await tapBox(fresh.getByRole("button", { name: "Invite to Stayblz" }), "Invite to Stayblz");
  await tapBox(member.getByRole("link", { name: "Stayblz member" }), "Stayblz member");
  await tapBox(member.getByRole("link", { name: "Invoice" }), "Invoice");
  await tapBox(member.getByRole("button", { name: "Edit" }), "Edit");
  await tapBox(member.getByRole("button", { name: "Archive" }), "Archive");
  await tapBox(page.getByRole("button", { name: "New client" }), "New client");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${shots}/barn-clients-desktop.png`, fullPage: true });

  await member.getByRole("button", { name: "Message" }).click();
  await expect(page).toHaveURL(/\/messages\/conv-ada$/);
  const chat = calls.find((call) => call.path === "/api/messages/people/user-ada/chat");
  expect(chat).toMatchObject({ method: "POST", body: {} });
  expect(calls.some((call) => /\/messages\/[^/]+\/messages/.test(call.path) || (call.body && typeof call.body === "object" && "text" in (call.body as object)))).toBe(false);

  await page.goto("/workspace/billing/clients");
  await fresh.getByRole("button", { name: "Invite to Stayblz" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite Cara New to Stayblz" });
  await expect(dialog.getByText("Nothing is sent unless you click Send.")).toBeVisible();
  await expect(dialog.getByText("cara@example.test")).toBeVisible();
  await expect(dialog.getByText("(859) 555-0177")).toBeVisible();
  const gradients = await dialog.locator("button, a").evaluateAll((els) =>
    els.filter((el) => getComputedStyle(el).backgroundImage.includes("gradient")).map((el) => (el.textContent ?? "").trim()),
  );
  expect(gradients).toEqual(["Copy invite link"]);
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(1440);
  expect(box!.y + box!.height).toBeLessThanOrEqual(900);
  await page.screenshot({ path: `${shots}/barn-invite-modal-desktop.png` });
  await dialog.getByRole("button", { name: "Copy invite link" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Link copied");
  await expect(dialog.getByLabel("Invite link")).toHaveValue("https://stayblz.test/invite/client/cara-token-01");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://stayblz.test/invite/client/cara-token-01");
  expect(calls.filter((call) => call.path === "/api/workspace/billing/clients/cara/invite").map((call) => call.body)).toEqual([{ channel: "link" }]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(fresh.getByRole("button", { name: /Invited/ })).toBeVisible();

  for (const width of [1280, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await overflow(page), String(width)).toBeLessThanOrEqual(0);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await tapBox(page.getByRole("button", { name: "Message" }).first(), "Message 390");
  await tapBox(page.getByRole("button", { name: "Invite to Stayblz" }).first(), "Invite 390");
  await page.screenshot({ path: `${shots}/barn-clients-390.png`, fullPage: true });
  await fresh.getByRole("button", { name: "Invite to Stayblz" }).click();
  const phone = page.getByRole("dialog", { name: "Invite Cara New to Stayblz" });
  await expect(phone).toBeVisible();
  const phoneBox = await phone.boundingBox();
  expect(phoneBox!.x).toBeGreaterThanOrEqual(0);
  expect(phoneBox!.y).toBeGreaterThanOrEqual(0);
  expect(phoneBox!.x + phoneBox!.width).toBeLessThanOrEqual(390);
  expect(phoneBox!.y + phoneBox!.height).toBeLessThanOrEqual(844);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${shots}/barn-invite-modal-390.png` });
});

test("Invite sheet falls back when text, email, or the invite API is off", async ({ page }) => {
  let mode: "sms" | "missing" = "sms";
  await signedIn(page, (path, route) => {
    if (!path.endsWith("/invite") || route.request().method() !== "POST") return false;
    if (mode === "missing") return route.fulfill({ status: 404, json: { code: "route_not_found", error: "missing" } }), true;
    return route.fulfill({ json: { url: "https://stayblz.test/invite/client/ben-token-01", delivered: false } }), true;
  });
  page.on("popup", (popup) => void popup.close());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing/clients");
  const benRow = page.getByRole("listitem").filter({ hasText: "Ben Client" });
  await benRow.getByRole("button", { name: /Invited/ }).click();
  const dialog = page.getByRole("dialog", { name: "Invite Ben Client to Stayblz" });
  await dialog.getByRole("button", { name: "Send by Text" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Texting isn't on yet. Nothing was sent.");
  await expect(dialog.getByRole("link", { name: "Open text" })).toHaveAttribute("href", /^sms:8595550199\?body=/);
  await dialog.getByRole("button", { name: "Send by Email" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Email isn't on yet. Nothing was sent.");
  const mail = await dialog.getByRole("link", { name: "Open email" }).getAttribute("href");
  expect(mail).toMatch(/^mailto:ben@example\.test\?/);
  expect(decodeURIComponent(mail ?? "")).toContain("https://stayblz.test/invite/client/ben-token-01");
  await page.keyboard.press("Escape");

  mode = "missing";
  await page.getByRole("listitem").filter({ hasText: "Cara New" }).getByRole("button", { name: "Invite to Stayblz" }).click();
  const fallback = page.getByRole("dialog", { name: "Invite Cara New to Stayblz" });
  await fallback.getByRole("button", { name: "Copy invite link" }).click();
  await expect(fallback.getByRole("status")).toHaveText("Link copied");
  await expect(fallback.getByLabel("Invite link")).toHaveValue(/\/signup\?ref=barn$/);
  await expect(fallback.getByText("The invite service isn't on yet.")).toBeVisible();
});

test("A client invite link signs the person up with the token", async ({ page }) => {
  const token = "barnclientinvite01";
  let signup: Record<string, unknown> | null = null;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === `/api/public/client-invites/${token}`) {
      return route.fulfill({ json: { barnName: "Canales Racing Stayblz", clientName: "Cara New", status: "pending" } });
    }
    if (path === "/api/auth/signup" && route.request().method() === "POST") {
      signup = route.request().postDataJSON();
      return route.fulfill({ json: { requiresVerification: true, message: "Check your inbox." } });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/invite/client/${token}`);
  await expect(page.getByRole("heading", { name: "Canales Racing Stayblz invited you to Stayblz" })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL(new RegExp(`clientInvite=${token}`));
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/login\\?.*clientInvite=${token}`));
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page).toHaveURL(new RegExp(`/signup\\?.*clientInvite=${token}`));
  await page.getByLabel("First name").fill("Cara");
  await page.getByLabel("Last name").fill("New");
  await page.getByLabel("Email address").fill("cara@example.test");
  await page.getByRole("textbox", { name: "Password", exact: true }).fill("HorseRacing1");
  await page.getByRole("textbox", { name: "Confirm password" }).fill("HorseRacing1");
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  expect(signup).toMatchObject({ clientInvite: token, ref: "barn", email: "cara@example.test" });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/invite/client/${token}`);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});
