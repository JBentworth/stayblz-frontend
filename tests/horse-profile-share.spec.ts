import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "badf9f51-f27f-4b6b-8fd1-b719c5d1aabe";
const ART = "/opt/cursor/artifacts";
const PROFILE = `https://stayblz-app.com/community/horses/${HORSE}`;
const TEXT = "Truge · Dialed In x Reggae Queen on Stayblz";

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Truge",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2014,
  color: "Dark bay or brown",
  sire: "Dialed In",
  dam: "Reggae Queen",
  status: "breeding",
  trainer: "",
  location: "Kentucky",
  description: "",
  owned: true,
  registryDocumented: true,
  breedConfirmed: true,
  breedConfirmationNeeded: false,
  mine: true,
  role: "lead",
  visibility: "private",
  coverImageId: null,
  stats: { starts: 4, wins: 1, places: 1, shows: 0, earningsCents: 1200000, lastRace: null },
  createdAt: "2026-04-01T00:00:00.000Z",
  updatedAt: "2026-04-01T00:00:00.000Z",
  images: [],
  records: [],
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
  disclaimer: "Stayblz does not establish legal ownership.",
};

const papers = [
  { id: "doc-1", type: "registration_certificate", title: "Jockey Club certificate" },
  { id: "doc-2", type: "registration_certificate", title: "Transfer record" },
];

async function stub(page: Page, vault: typeof papers, documented = true) {
  const body = { ...horse, registryDocumented: documented };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { ownershipStates: true, filingWizard: true, registryDocumentCenter: true } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/community/me") {
      return route.fulfill({ json: { person: { id: ME, name: "Demo Owner", headline: "Owner" }, settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true } } });
    }
    if (path === `/api/community/people/${ME}/horses`) return route.fulfill({ json: { horses: [body], restricted: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: body } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/registry-documents")) {
      return route.fulfill({ json: { breed: "Thoroughbred", registry: "JC", groups: [{ category: "registration", documents: [] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: vault } });
    if (path.includes("/provider-invites")) return route.fulfill({ json: { horses: [], invites: [] } });
    return route.fulfill({ json: {} });
  });
}

async function openShare(page: Page) {
  await page.getByRole("button", { name: "Share Truge" }).first().click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

test("horse profile share menu and collapsed registration documents", async ({ page, context }) => {
  test.setTimeout(180_000);
  mkdirSync(ART, { recursive: true });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await stub(page, papers);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${HORSE}`);
  const disclosure = page.getByRole("button", { name: /Registration documents/ });
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  await expect(disclosure).toContainText("2 on file");
  const box = await disclosure.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  const section = page.locator("#horse-documents");
  await section.scrollIntoViewIfNeeded();
  await section.screenshot({ path: `${ART}/horse-documents-collapsed-1280.png` });

  const top = await disclosure.boundingBox();
  await disclosure.click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Drop a PDF or photo here")).toBeVisible();
  await expect(page.getByText("Jockey Club certificate")).toBeVisible();
  const opened = await disclosure.boundingBox();
  expect(Math.abs((opened?.y ?? 0) - (top?.y ?? 0))).toBeLessThanOrEqual(1);
  const motion = await page.locator(".dc-fold").evaluate((node) => getComputedStyle(node).transitionProperty);
  expect(motion).toContain("grid-template-rows");
  await section.screenshot({ path: `${ART}/horse-documents-expanded-1280.png` });
  await disclosure.click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");

  const menu = await openShare(page);
  await expect(menu.getByText("Only people with access can open this link.")).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Copy link" })).toBeVisible();
  const facebook = menu.getByRole("menuitem", { name: "Facebook" });
  await expect(facebook).toHaveAttribute("href", `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(PROFILE)}`);
  const xHref = await menu.getByRole("menuitem", { name: "X", exact: true }).getAttribute("href");
  expect(xHref).toContain("https://x.com/intent/post?");
  expect(decodeURIComponent(xHref ?? "")).toContain(TEXT);
  expect(decodeURIComponent(xHref ?? "")).toContain(PROFILE);
  const sms = await menu.getByRole("menuitem", { name: "Text message" }).getAttribute("href");
  expect(sms?.startsWith("sms:?&body=")).toBe(true);
  expect(decodeURIComponent(sms ?? "")).toContain(TEXT);
  await expect(menu.getByRole("menuitem", { name: "WhatsApp" })).toHaveAttribute("href", /wa\.me\/\?text=/);
  await expect(menu.getByRole("menuitem", { name: "Email" })).toHaveAttribute("href", /^mailto:\?subject=/);
  for (const name of ["Copy link", "Text message", "Facebook", "X", "WhatsApp", "Email"]) {
    const item = await menu.getByRole("menuitem", { name, exact: true }).boundingBox();
    expect(item?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await menu.screenshot({ path: `${ART}/horse-share-popover-1280.png` });
  await page.screenshot({ path: `${ART}/horse-share-popover-page-1280.png` });
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await page.setViewportSize({ width: 1440, height: 900 });
  await openShare(page);
  await page.getByRole("menu").screenshot({ path: `${ART}/horse-share-popover-1440.png` });
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 768, height: 900 });
  await openShare(page);
  await page.screenshot({ path: `${ART}/horse-share-sheet-768.png` });
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".cm-horse-page").evaluate((el) => { el.scrollTop = 0; });
  await section.scrollIntoViewIfNeeded();
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  await section.screenshot({ path: `${ART}/horse-documents-collapsed-390.png` });
  await disclosure.click();
  await expect(page.getByText("Jockey Club certificate")).toBeVisible();
  await page.locator(".cm-horse-page").evaluate((el) => {
    el.style.position = "static";
    el.style.overflow = "visible";
    el.style.height = "auto";
    el.style.inset = "auto";
    document.querySelectorAll<HTMLElement>(".gx-header, .gx-tabbar").forEach((node) => {
      node.style.visibility = "hidden";
    });
  });
  await section.screenshot({ path: `${ART}/horse-documents-expanded-390.png` });
  await page.locator(".cm-horse-page").evaluate((el) => {
    el.style.position = "";
    el.style.overflow = "";
    el.style.height = "";
    el.style.inset = "";
    document.querySelectorAll<HTMLElement>(".gx-header, .gx-tabbar").forEach((node) => {
      node.style.visibility = "";
    });
  });
  await disclosure.click();
  await openShare(page);
  await page.screenshot({ path: `${ART}/horse-share-sheet-390.png` });
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PROFILE);
  await page.keyboard.press("Escape");

  await page.goto(`/community/horses/${HORSE}#horse-documents`);
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: /Registration documents/ }).click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  await page.locator("a[href='#horse-documents']").click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/account/horses");
  await page.getByRole("button", { name: "Share Truge" }).click();
  await expect(page.getByRole("menu").getByRole("menuitem", { name: "Copy link" })).toBeVisible();
});

test("registration summary names papers or none, and a phone uses the system share sheet", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    const calls: ShareData[] = [];
    (window as unknown as { __shares: ShareData[] }).__shares = calls;
    navigator.share = async (data) => {
      calls.push(data ?? {});
    };
  });
  await stub(page, [], false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("button", { name: /Registration documents/ })).toContainText("None yet");

  await page.unroute("**/api/**");
  await stub(page, [], true);
  await page.reload();
  await expect(page.getByRole("button", { name: /Registration documents/ })).toContainText("Registry papers on file");

  await page.getByRole("button", { name: "Share Truge" }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  const shared = await page.evaluate(() => (window as unknown as { __shares: ShareData[] }).__shares);
  expect(shared[0]).toMatchObject({ title: "Truge", text: TEXT, url: PROFILE });
});
