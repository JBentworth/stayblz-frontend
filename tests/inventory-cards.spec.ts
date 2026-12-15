import { mkdir } from "node:fs/promises";
import { test, expect } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const member = {
  id: ME,
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "owner" },
};
const person = {
  id: ME,
  name: "Member User",
  headline: "Owner",
  me: true,
  horses: 3,
  starts: 4,
  wins: 1,
  earningsCents: 120000,
  followers: 2,
  followingCount: 1,
  posts: 0,
  isFollowing: false,
  followsYou: false,
  inventoryOpen: true,
  lastActive: null,
  joinedAt: "2026-01-01T00:00:00.000Z",
};

function horse(id: string, name: string, sire: string, dam: string, damSire?: string | null) {
  return {
    id,
    ownerId: ME,
    name,
    breed: "Thoroughbred",
    sex: "filly",
    foaledYear: 2022,
    color: "Bay",
    sire,
    dam,
    ...(damSire === undefined ? {} : { damSire }),
    status: "racing",
    trainer: "",
    location: "",
    description: "",
    visibility: "members",
    coverImageId: null,
    imageCount: 0,
    stats: { starts: 3, wins: 1, places: 0, shows: 1, earningsCents: 45000, lastRace: null },
    mine: true,
    role: "lead",
    breedConfirmed: false,
    breedConfirmationNeeded: true,
    registryDocumented: false,
    owned: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const horses = [
  horse("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "Sota Summers", "Omaha Beach", "Blenheim Palace", "Northern Dancer"),
  horse("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "Partial Pedigree", "Justify", "", null),
  horse("cccccccc-cccc-4ccc-8ccc-cccccccccccc", "Unnamed Lines", "", ""),
];

const detail = {
  ...horses[0],
  images: [],
  records: [],
  owner: { id: ME, name: "Member User", headline: "Owner", isFollowing: false, me: true },
};

async function mock(page: import("@playwright/test").Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/features") return route.fulfill({ json: { filingWizard: true, registryDocumentCenter: true, registryFilings: true, breedConfirmation: true } });
    if (path === "/api/community/me") return route.fulfill({ json: { settings: { headline: "Owner", inventoryVisibility: "members", showEarnings: true, listed: true }, person } });
    if (path === `/api/community/people/${ME}/horses`) return route.fulfill({ json: { horses, restricted: false } });
    if (path === `/api/community/horses/${horses[0].id}`) return route.fulfill({ json: { horse: detail } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/registry-documents")) {
      return route.fulfill({
        json: {
          registry: "JC",
          groups: [{
            category: "registration",
            documents: [
              { key: "jc-foal", title: "Foal Registration", category: "registration", prefill: { total: 4, filled: 1 } },
              { key: "jc-name", title: "Name Claim", category: "registration", prefill: { total: 2, filled: 0 } },
            ],
          }],
        },
      });
    }
    if (path.includes("/documents")) return route.fulfill({ json: { documents: [] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

test("inventory cards and the papers row", async ({ page }) => {
  test.setTimeout(90000);
  await mkdir(SHOTS, { recursive: true });
  await mock(page);

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.goto("/account/horses");
    await expect(page.getByRole("heading", { name: "Inventory" })).toBeVisible();
    const cards = page.locator("article.cm-horse");
    await expect(cards).toHaveCount(3);
    await expect(cards.first().getByRole("link", { name: "File next" })).toHaveCount(0);
    await expect(cards.first().getByText("Breed not yet confirmed")).toHaveCount(0);
    await expect(cards.nth(0).getByText("Omaha Beach")).toBeVisible();
    await expect(cards.nth(0).getByText("Blenheim Palace")).toBeVisible();
    await expect(cards.nth(0).getByText("Dam Sire")).toBeVisible();
    await expect(cards.nth(0).getByText("Northern Dancer")).toBeVisible();
    await expect(cards.nth(0).getByRole("link", { name: "Add", exact: true })).toHaveCount(0);
    await expect(cards.nth(1).getByText("Justify")).toBeVisible();
    await expect(cards.nth(1).getByText("Dam Sire")).toBeVisible();
    await expect(cards.nth(1).getByRole("link", { name: "Add", exact: true })).toHaveCount(2);
    await expect(cards.nth(2).getByRole("link", { name: "Add pedigree" })).toBeVisible();
    await expect(cards.nth(2).getByRole("link", { name: "Add", exact: true })).toHaveCount(0);
    await expect(cards.nth(2).getByText("Dam Sire")).toHaveCount(0);
    const heights = await cards.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().height)));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(1);
    const clipped = await cards.evaluateAll((nodes) =>
      nodes.some((node) => node.scrollWidth > node.clientWidth + 1 || [...node.querySelectorAll(".cm-pedigree dt")].some((el) => el.scrollWidth > el.clientWidth + 1)),
    );
    expect(clipped).toBe(false);
    const add = cards.nth(2).getByRole("link", { name: "Add pedigree" });
    expect((await add.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    if (width === 390) {
      await page.evaluate(() => {
        document.querySelectorAll<HTMLElement>(".gx-header, .gx-tabbar").forEach((el) => {
          el.style.display = "none";
        });
      });
    }
    await page.screenshot({ path: `${SHOTS}/inventory-grid-${width}.png`, fullPage: true, animations: "disabled" });
  }

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await page.addInitScript(() => {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith("stayblz.papers")) localStorage.removeItem(key);
      }
    });
    await page.goto(`/community/horses/${horses[0].id}`);
    const summary = page.getByRole("button", { name: /Registration & papers/ });
    await expect(page.getByRole("term").filter({ hasText: "Dam Sire" })).toBeVisible();
    await expect(page.getByText("Northern Dancer")).toBeVisible();
    await expect(summary).toBeVisible();
    await expect(summary).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("heading", { name: "Jockey Club forms" })).toBeHidden();
    await page.addStyleTag({
      content: ".gx-header,.gx-tabbar,.gx-shell.has-tabbar::after{display:none!important}.gx-main,.cm-horse-page{position:static!important;height:auto!important;max-height:none!important;overflow:visible!important}",
    });
    await summary.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/inventory-papers-collapsed-${width}.png`, fullPage: true, animations: "disabled" });
    await summary.click();
    await page.getByRole("button", { name: "Registry forms" }).click();
    await expect(page.getByRole("heading", { name: "Jockey Club forms" })).toBeVisible();
    await expect(summary).toHaveAttribute("aria-expanded", "true");
    const toggle = await summary.boundingBox();
    expect(toggle?.height ?? 0).toBeGreaterThanOrEqual(44);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${SHOTS}/inventory-papers-expanded-${width}.png`, fullPage: true, animations: "disabled" });
  }
});

test("the horse editor offers Dam Sire beside Dam", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/horses");
  await page.getByRole("button", { name: "Edit Sota Summers" }).click();
  const damSire = page.getByLabel("Dam Sire");
  await expect(damSire).toBeVisible();
  await expect(damSire).toHaveValue("Northern Dancer");
  const box = await damSire.boundingBox();
  expect(box!.height ?? 0).toBeGreaterThanOrEqual(44);
  await damSire.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/inventory-editor-390.png`, animations: "disabled" });
});
