import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { injectShareMeta } from "../src/share/ogDocument";
import { buildHorseShareMeta, previewHorseFromShareId } from "../src/share/horseOg";

const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJDaGlyaW5nbyIsImJyZWVkIjoiIiwidHJhaW5lciI6IiIsInN0YXJ0cyI6bnVsbCwid2lucyI6bnVsbCwicGxhY2VzIjpudWxsLCJsb2ciOm51bGx9";
const CLEAN = `https://stayblz-app.com/h/${ID}`;
const ME = "11111111-1111-4111-8111-111111111111";
const CHAT = "22222222-2222-4222-8222-222222222222";
const PERSON = "33333333-3333-4333-8333-333333333333";

const member = {
  id: ME,
  username: "rita",
  displayName: "Rita Owner",
  role: "member",
};

async function mockGuest(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: { id: ID, name: "Chiringo", source: "race_data", breed: "", trainer: "", starts: null, wins: null, code: "gallops" },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function mockMember(page: Page) {
  const sent: unknown[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "dark");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: { id: ID, name: "Chiringo", source: "race_data", breed: "", trainer: "", starts: null, wins: null, code: "gallops" },
      });
    }
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: true, id: "virtual-chiringo" } });
    if (path === "/api/messages" && method === "GET") {
      return route.fulfill({
        json: {
          conversations: [
            {
              id: CHAT,
              kind: "direct",
              title: "Sam Seller",
              participants: ["Sam Seller"],
              lastMessage: "See you at the barn",
              lastMessageMine: false,
              lastMessageAt: "2026-12-22T12:00:00Z",
              unread: false,
              request: false,
              waiting: false,
              canInvite: false,
            },
          ],
        },
      });
    }
    if (path === "/api/messages/people/contacts") return route.fulfill({ json: { people: [{ id: PERSON, name: "Alex Member" }] } });
    if (path === "/api/messages/people/search") return route.fulfill({ json: { people: [{ id: PERSON, name: "Alex Member" }] } });
    if (path === `/api/messages/people/${PERSON}/chat` && method === "POST") {
      return route.fulfill({ json: { conversation: { id: CHAT, title: "Alex Member", messages: [] } } });
    }
    if (path === `/api/messages/${CHAT}/messages` && method === "POST") {
      sent.push(request.postDataJSON());
      return route.fulfill({ json: { message: { id: "m1", body: "ok" } } });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  return { sent };
}

async function openShare(page: Page) {
  await page.goto(`/h/${ID}?promptFollow=1`);
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
  await page.getByRole("button", { name: "Share Chiringo" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Chiringo" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function noOverflow(page: Page, width: number) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${width}px`).toBeLessThanOrEqual(1);
}

test("ff_ horse Open Graph tags are website cards a crawler can read", () => {
  const horse = previewHorseFromShareId(ID);
  const meta = buildHorseShareMeta(horse, ID);
  const html = injectShareMeta(readFileSync("index.html", "utf8"), meta);
  expect(meta.url).toBe(CLEAN);
  expect(html).toContain('property="og:type" content="website"');
  expect(html).toContain('property="og:site_name" content="Stayblz"');
  expect(html).toContain('property="og:title" content="Chiringo on Stayblz"');
  expect(html).toContain(`property="og:url" content="${CLEAN}"`);
  expect(html).toContain('name="twitter:card"');
  expect(html).toContain('name="twitter:title" content="Chiringo on Stayblz"');
  expect(html).not.toContain("Horse Racing, Horses, and Stables in One Place");
  expect(readFileSync("middleware.ts", "utf8")).toContain('"/h/:id"');
});

test("the share email summary uses the horse page career starts and wins", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: { id: ID, name: "Chiringo", source: "race_data", breed: "", trainer: "", starts: 2, wins: 0, code: "gallops", statsWindow: "none" },
      });
    }
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          statsWindow: "none",
          careerStats: { starts: 24, wins: 5, earningsUsd: 180000 },
          races: [
            { date: "2026-12-12", track: "Fair Grounds", raceNumber: 7, finish: 1, fieldSize: 8 },
            { date: "2026-11-02", track: "Churchill Downs", raceNumber: 4, finish: 6, fieldSize: 9 },
          ],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${ID}?promptFollow=1`);
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
  await expect(page.locator(".ph-stats")).toContainText("24");
  await expect(page.locator(".ph-stats")).toContainText("5");
  await page.getByRole("button", { name: "Share Chiringo" }).click();
  const dialog = page.getByRole("dialog", { name: "Share Chiringo" });
  const mail = decodeURIComponent((await dialog.getByRole("link", { name: "Email" }).getAttribute("href")) ?? "");
  expect(mail).toContain("24 starts, 5 wins");
  expect(mail).not.toContain("2 starts, 0 wins");
  expect(mail).toContain(CLEAN);
  expect(mail).not.toContain("promptFollow");
});

test("a signed-out ff_ horse page shares by text, email, Facebook, and copy", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockGuest(page);
  const dialog = await openShare(page);

  await expect(dialog.getByRole("button", { name: "Stayblz Chat" })).toBeVisible();
  const sms = dialog.getByRole("link", { name: "Text Message" });
  const email = dialog.getByRole("link", { name: "Email" });
  const facebook = dialog.getByRole("link", { name: "Facebook" });
  await expect(sms).toHaveAttribute("href", new RegExp(`sms:\\?&body=.*${encodeURIComponent(CLEAN).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  await expect(sms).not.toHaveAttribute("href", /promptFollow/);
  await expect(email).toHaveAttribute("href", /mailto:\?subject=/);
  const mail = decodeURIComponent((await email.getAttribute("href")) ?? "");
  expect(mail).toContain("Check out Chiringo on Stayblz");
  expect(mail).toContain(CLEAN);
  expect(mail).not.toContain("promptFollow");
  await expect(facebook).toHaveAttribute("href", `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(CLEAN)}`);
  await expect(facebook).toHaveAttribute("target", "_blank");
  await expect(facebook).toHaveAttribute("rel", "noopener noreferrer");

  await dialog.getByRole("button", { name: "Copy link" }).click();
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CLEAN);

  await dialog.getByRole("button", { name: "Stayblz Chat" }).click();
  await expect(dialog.getByText("Sign in to send this horse")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Sign in to Stayblz Chat" })).toHaveAttribute(
    "href",
    `/login?returnTo=${encodeURIComponent(`/h/${ID}`)}`,
  );

  for (const width of [390, 1280]) {
    await noOverflow(page, width);
    const share = page.getByRole("button", { name: "Share Chiringo" });
    const box = await share.boundingBox();
    expect(box && box.height >= 44, `${width}px share`).toBeTruthy();
  }
});

test("a signed-in member can send an ff_ horse into Stayblz Chat", async ({ page }) => {
  const { sent } = await mockMember(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const dialog = await openShare(page);
  await dialog.getByRole("button", { name: "Stayblz Chat" }).click();
  await expect(dialog.getByRole("option", { name: /Sam Seller/ })).toBeVisible();
  await dialog.getByRole("option", { name: /Sam Seller/ }).click();
  await dialog.getByLabel("Note (optional)").fill("Watch this one");
  await dialog.getByRole("button", { name: "Send in Stayblz Chat" }).click();
  await expect(dialog.getByText("Sent to Sam Seller.")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Open the chat" })).toHaveAttribute("href", `/messages/${CHAT}`);
  expect(sent).toHaveLength(1);
  const body = sent[0] as { body: string; clientId: string };
  expect(body.body).toContain("Watch this one");
  expect(body.body).toContain(CLEAN);
  expect(body.body).not.toContain("promptFollow");
  expect(body.clientId).toBeTruthy();
});

test("the horse share sheet stays on screen in light and dark at phone and desktop widths", async ({ page }) => {
  await mockGuest(page);
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      const dialog = await openShare(page);
      await expect(dialog.getByRole("button", { name: "Copy link" })).toBeVisible();
      await expect(dialog.getByRole("link", { name: "Facebook" })).toBeVisible();
      await noOverflow(page, width);
      const copyBtn = dialog.getByRole("button", { name: /Copy link|Copied/ });
      await copyBtn.scrollIntoViewIfNeeded();
      await expect.poll(async () => (await copyBtn.boundingBox())?.height ?? 0, `${theme} ${width}px copy`).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: `/opt/cursor/artifacts/horse-share-${theme}-${width}.png` });
      await dialog.getByRole("button", { name: "Close" }).click();
    }
  }
});
