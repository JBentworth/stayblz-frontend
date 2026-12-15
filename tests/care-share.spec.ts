import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SHARE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const user = { id: ME, username: "ann", displayName: "Ann Archer", role: "member", email: "ann@example.test" };

const share = {
  id: SHARE,
  horseId: HORSE,
  role: "vet",
  permission: "add_records",
  name: "Cal Cole",
  email: "cal@example.test",
  phone: "",
  accountId: "c3333333-3333-4333-8333-333333333333",
  status: "active",
  arrivedAt: "2026-12-01",
  leftAt: "2026-12-04",
  accessAfterLeave: "view",
  dayRateCents: 2500,
  createdAt: "2026-12-01T00:00:00.000Z",
  endedAt: null,
  bill: {
    days: 3,
    dayRateCents: 2500,
    subtotalCents: 7500,
    extrasCents: 500,
    totalCents: 8000,
    rule: "Counts the arrival day, not the departure day. A stay that is still open counts through today. Arriving and leaving on the same day counts as 0 days.",
  },
  events: [{
    id: "evt-1",
    field: "left_at",
    from: "",
    to: "2026-12-04",
    changedBy: "Ann Archer",
    changedAt: "2026-12-15T00:00:00.000Z",
    needsConfirm: true,
    confirmedBy: null,
    confirmedAt: null,
    canConfirm: true,
  }],
  charges: [{ id: "chg-1", description: "Poultice", date: "2026-12-02", amountCents: 500, createdAt: "2026-12-02T00:00:00.000Z" }],
};

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "April Foal",
  breed: "Thoroughbred",
  sex: "filly",
  foaledYear: 2024,
  color: "Bay",
  sire: "Khozan",
  dam: "Shes Got the Look",
  status: "retired",
  trainer: "",
  location: "Kentucky",
  description: "",
  mine: true,
  role: "lead",
  visibility: "private",
  coverImageId: null,
  ownershipStatus: "unverified",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
  createdAt: "2026-04-01T00:00:00.000Z",
  updatedAt: "2026-04-01T00:00:00.000Z",
  images: [],
  records: [],
  owner: { id: ME, name: "Ann Archer", headline: "Owner", isFollowing: false, me: true },
};

async function install(page: import("@playwright/test").Page, simple: boolean) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    const style = document.createElement("style");
    style.textContent = ".ws-page > * > *, .sb-stagger > *, .gx-page, .care-card, .gx-glass, .modal, .modal-overlay { animation: none !important; opacity: 1 !important; }";
    document.documentElement.appendChild(style);
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/features") {
      return route.fulfill({
        json: { ownershipStates: true, transfers: true, breedConfirmation: true, careSimpleShare: simple },
      });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path === `/api/horses/${HORSE}/care`) {
      return route.fulfill({ json: { role: "lead", access: "owner", canWrite: true, canTransfer: true, canSend: true, canInvite: simple, canClaim: true, horse: { id: HORSE, name: "April Foal", breed: "Thoroughbred" } } });
    }
    if (path === `/api/horses/${HORSE}/shares`) return route.fulfill({ json: { shares: [share], canInvite: true, canWriteRecords: true, rule: share.bill.rule } });
    if (path === `/api/horses/${HORSE}/records`) return route.fulfill({ json: { records: [] } });
    if (path === "/api/care-shares/assigned") {
      return route.fulfill({ json: { horses: [{ ...share, horseName: "April Foal", ownerName: "Ann Archer", breed: "Thoroughbred" }], rule: share.bill.rule } });
    }
    if (path.startsWith("/api/community/people")) return route.fulfill({ json: { people: [], page: 1, hasNext: false } });
    if (path.includes("/transfers")) return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: {} });
  });
}

test("care share screens at phone, tablet, and desktop widths", async ({ page }) => {
  mkdirSync(ART, { recursive: true });
  await install(page, true);
  const widths = [390, 768, 1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/account/horses/${HORSE}/care`);
    await expect(page.getByRole("heading", { name: "Share with your trainer, vet or farrier" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Can add records" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cal Cole" })).toBeVisible();
    await expect(page.getByText("Changed by Ann Archer on Dec 15, 2026")).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
    await expect(page.getByText("Poultice")).toBeVisible();
    await expect(page.getByText("$80.00").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Claim" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Access" })).toHaveCount(0);
    await page.screenshot({ path: `${ART}/care-share-${width}.png`, fullPage: true });
    if (width === 390 || width === 1280) {
      await page.locator(".care-share-card").screenshot({ path: `${ART}/care-stay-bill-${width}.png` });
    }
    const fold = page.getByText("Ownership & papers");
    await fold.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${ART}/care-ownership-collapsed-${width}.png`, fullPage: true });
    await fold.click();
    await expect(page.getByRole("heading", { name: "Claim ownership" })).toBeVisible();
    await expect(page.getByText("Stayblz does not establish legal ownership")).toBeVisible();
    await expect(page.getByRole("link", { name: "Upload registry papers" })).toHaveCount(0);
    await page.screenshot({ path: `${ART}/care-ownership-open-${width}.png`, fullPage: true });
    await page.goto("/account/assigned");
    await expect(page.getByRole("heading", { name: "Assigned horses" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "April Foal" })).toBeVisible();
    await expect(page.getByText("Owner Ann Archer")).toBeVisible();
    await page.locator(".care-page").screenshot({ path: `${ART}/care-assigned-${width}.png` });
  }
});

test("with the flag off, Care still opens on Claim", async ({ page }) => {
  await install(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/account/horses/${HORSE}/care?panel=claim`);
  await expect(page.getByRole("heading", { name: "Claim ownership" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Claim", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Transfer", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Records", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Access", exact: true })).toBeVisible();
  await expect(page.getByText("Stayblz does not establish legal ownership")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Share with your trainer, vet or farrier" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Share" })).toHaveCount(0);
});

test("vendor horse view and the invite accept page", async ({ page }) => {
  mkdirSync(ART, { recursive: true });
  await install(page, true);
  await page.route(`**/api/community/horses/${HORSE}`, async (route) => {
    await route.fulfill({
      json: {
        horse: { ...horse, mine: false, role: null, careAccess: "provider", owner: { ...horse.owner, me: false } },
      },
    });
  });
  await page.route(`**/api/horses/${HORSE}/care`, async (route) => {
    await route.fulfill({
      json: { role: "provider", access: "edit_records", canWrite: true, canTransfer: false, canSend: false, canInvite: false, canClaim: false, horse: { id: HORSE, name: "April Foal", breed: "Thoroughbred" } },
    });
  });
  await page.route(`**/api/horses/${HORSE}/shares`, async (route) => {
    await route.fulfill({ json: { shares: [share], canInvite: false, rule: share.bill.rule } });
  });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(`/account/horses/${HORSE}/care`);
  await expect(page.getByRole("heading", { name: "Cal Cole" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeVisible();
  await expect(page.getByText("Poultice")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Share with your trainer, vet or farrier" })).toHaveCount(0);
  await expect(page.getByText("Ownership & papers")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Claim" })).toHaveCount(0);
  await page.locator(".care-page").screenshot({ path: `${ART}/care-vendor-390.png` });

  await page.goto(`/care/share/${"ab".repeat(32)}`);
  await expect(page.getByRole("heading", { name: "Horse shared with you" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
  await expect(page.getByText("This is not ownership.")).toBeVisible();
  await page.locator(".care-page").screenshot({ path: `${ART}/care-accept-390.png` });
});
