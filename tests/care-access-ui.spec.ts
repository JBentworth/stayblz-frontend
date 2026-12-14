import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "99999999-9999-4999-8999-999999999999";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/cursor/stores/self/artifacts";

const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member", email: "jason@example.com" };

function horse(extra: Record<string, unknown>) {
  return {
    id: HORSE,
    ownerId: extra.mine === false ? OTHER : ME,
    name: "Avant Glory",
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: 2019,
    color: "Bay",
    sire: "Khozan",
    dam: "Shes Got the Look",
    status: "racing",
    trainer: "",
    location: "",
    description: "",
    owned: false,
    registryDocumented: false,
    mine: true,
    role: "lead",
    careAccess: "lead",
    visibility: "members",
    coverImageId: null,
    stats: { starts: 4, wins: 1, places: 0, shows: 1, earningsCents: 1200000, lastRace: null },
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    images: [],
    records: [],
    owner: { id: extra.mine === false ? OTHER : ME, name: extra.mine === false ? "Ann Archer" : "Jason Berry", headline: "Owner", isFollowing: false, me: extra.mine !== false },
    ...extra,
  };
}

async function boot(page: Page, current: Record<string, unknown>, caring: unknown[] = []) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/community/me") return route.fulfill({ json: { person: { id: ME, name: "Jason Berry", followers: 2 }, settings: { inventoryVisibility: "members", showEarnings: true } } });
    if (path === `/api/community/people/${ME}/horses`) return route.fulfill({ json: { horses: current.mine === false ? [] : [current], restricted: false } });
    if (path === "/api/community/horse-invites") return route.fulfill({ json: { invites: [] } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
    if (path === "/api/features") return route.fulfill({ json: { ownershipStates: true, transfers: true, workoutVideos: false, registryDocumentCenter: false, catalogLookup: false } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse: current } });
    if (path === `/api/community/horses/${HORSE}/posts`) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horses/${HORSE}/care`) {
      if (current.careAccess === "lead" || current.careAccess === "coowner" || current.careAccess === "provider") {
        return route.fulfill({
          json: {
            role: current.careAccess,
            access: current.careAccess === "provider" ? "view" : "owner",
            canWrite: current.careAccess === "lead",
            canTransfer: current.careAccess === "lead",
            canSend: current.careAccess === "lead",
            canClaim: current.careAccess === "lead",
            horse: { id: HORSE, name: "Avant Glory", breed: "Thoroughbred" },
          },
        });
      }
      return route.fulfill({ status: 404, json: { error: "That horse isn't available." } });
    }
    if (path === "/api/provider-invites/horses") return route.fulfill({ json: { horses: caring } });
    if (path === `/api/horses/${HORSE}/records`) return route.fulfill({ json: { records: [] } });
    return route.fulfill({ json: {} });
  });
}

async function top(page: Page) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelector(".cm-horse-page")?.scrollTo(0, 0);
  });
}

async function shot(page: Page, name: string) {
  if (!existsSync(ART)) mkdirSync(ART, { recursive: true });
  await page.screenshot({ path: `${ART}/${name}.png`, fullPage: false });
}

for (const width of [390, 768, 1280, 1440]) {
  test(`care entry points at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 });
    const lead = horse({ careAccess: "lead", role: "lead", mine: true });
    await boot(page, lead);
    await page.goto(`/community/horses/${HORSE}`);
    const careLink = page.getByRole("link", { name: "Care", exact: true });
    await expect(careLink).toBeVisible();
    await expect(page.getByRole("heading", { name: "Avant Glory", exact: true })).toBeVisible();
    await top(page);
    await shot(page, `care-entry-profile-${width}`);

    const coowner = horse({ careAccess: "coowner", role: "coowner", mine: true });
    await boot(page, coowner);
    await page.goto(`/community/horses/${HORSE}?as=coowner`);
    await expect(page.getByRole("heading", { name: "Avant Glory", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Care", exact: true })).toBeVisible();
    await page.locator(".cm-horse-page").screenshot({ path: `${ART}/care-entry-coowner-${width}.png` });
    await page.goto(`/account/horses/${HORSE}/care`);
    await expect(page.getByText("Transfer stays with the lead owner.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Transfer", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add record" })).toHaveCount(0);

    await boot(page, horse({ mine: false, role: null, careAccess: null }), [
      { horseId: HORSE, name: "Avant Glory", breed: "Thoroughbred", providerType: "vet", access: "view" },
    ]);
    await page.goto("/account/horses");
    const caringTitle = page.getByRole("heading", { name: "Horses I care for" });
    await expect(caringTitle).toBeVisible();
    await expect(page.getByRole("link", { name: /Avant Glory/ })).toBeVisible();
    await page.locator(".care-caring").screenshot({ path: `${ART}/care-entry-caring-${width}.png` });

    await page.goto(`/community/horses/${HORSE}`);
    await expect(page.getByRole("link", { name: "Care", exact: true })).toHaveCount(0);
    await page.goto(`/account/horses/${HORSE}/care`);
    await expect(page.getByText("You don't have access to this horse's care.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to My horses" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add record" })).toHaveCount(0);
    await shot(page, `care-no-access-${width}`);
  });
}
