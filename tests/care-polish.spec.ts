import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "badf9f51-f27f-4b6b-8fd1-b719c5d1aabe";
const ART = "/opt/cursor/artifacts";
const FORM = "jc_live_foal";

async function expandPapers(page: Page, row?: string) {
  const summary = page.getByRole("button", { name: "Registration & papers" });
  if ((await summary.getAttribute("aria-expanded")) !== "true") await summary.click();
  if (!row) return;
  const inner = page.getByRole("button", { name: row, exact: true });
  if ((await inner.getAttribute("aria-expanded")) !== "true") await inner.click();
}

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Truge",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2021,
  color: "Bay",
  sire: "Dialed In",
  dam: "Reggae Queen",
  status: "breeding",
  trainer: "",
  location: "Kentucky",
  description: "",
  owned: false,
  registryDocumented: false,
  breedConfirmed: false,
  breedConfirmationNeeded: true,
  breedConfirmStatus: null,
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  ownershipStatus: "unverified",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
  createdAt: "2026-04-01T00:00:00.000Z",
  updatedAt: "2026-04-01T00:00:00.000Z",
  images: [],
  records: [],
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
  disclaimer: "Stayblz does not establish legal ownership.",
};

const form = {
  key: FORM,
  title: "LIVE FOAL REPORT AND A VERY LONG REGISTRY TITLE",
  category: "registration",
  fillable: true,
  whoSigns: "The owner signs.",
  fees: [],
  feeNote: null,
  rush: null,
  prefill: { total: 4, filled: 0, missing: [] },
  filing: null,
  submission: { methods: [{ type: "mail", address: "The Jockey Club" }], methodTypes: ["mail"], mailAddress: "The Jockey Club" },
};

test("care polish: empty drafts, send, transfer, tabs, and the filing header", async ({ page }) => {
  test.setTimeout(180_000);
  mkdirSync(ART, { recursive: true });
  await page.addInitScript((key) => {
    localStorage.setItem("stayblz.theme", "light");
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ index: 0, speed: "", payment: "", answers: {}, ir: false }));
  }, `stayblz.filing.${HORSE}.${FORM}`);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { ownershipStates: true, transfers: true, breedConfirmation: true, filingWizard: true, registryDocumentCenter: true, registryFilings: true } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: true, promptedAt: "2026-12-01T00:00:00.000Z", devices: 1 }, categories: [], push: { available: false } } });
    }
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horses/${HORSE}/care`) return route.fulfill({ json: { role: "lead", access: "owner", canWrite: true, canTransfer: false, canSend: false, canClaim: true, horse: { id: HORSE, name: "Truge", breed: "Thoroughbred" } } });
    if (path.includes("/registry-documents") && !path.includes("prefill") && !path.includes("status")) {
      return route.fulfill({ json: { breed: "Thoroughbred", registry: "JC", groups: [{ category: "registration", documents: [form] }, { category: "transfer", documents: [{ ...form, key: "jc_transfer", title: "Transfer of Ownership Form", category: "transfer" }] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.includes("/registry-inbox")) return route.fulfill({ json: { address: "reg-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@stayblz-app.com" } });
    if (path.includes("/transfers")) return route.fulfill({ status: 404, json: {} });
    if (path.endsWith("/providers")) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return route.fulfill({ json: { providers: [] } });
    }
    if (path.endsWith("/activity")) return route.fulfill({ json: { activity: [] } });
    if (path.includes("/filings")) return route.fulfill({ json: { filings: [], documents: [] } });
    if (path.includes("/records")) return route.fulfill({ json: { records: [] } });
    if (path.includes("/papers")) return route.fulfill({ json: { papers: [] } });
    return route.fulfill({ json: {} });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  const file = page.locator("#file-next-slot").getByRole("button");
  await expect(file).toHaveText(/File next/);
  await expect(file).not.toHaveText(/Continue filing/);
  const left = await page.evaluate((key) => localStorage.getItem(key), `stayblz.filing.${HORSE}.${FORM}`);
  expect(left).toBeNull();

  await file.click();
  await expect(page.getByRole("heading", { name: /Live Foal Report/i })).toBeVisible();
  await expect(page.getByText(/^Step 1 of /)).toBeVisible();
  const close = page.getByRole("button", { name: "Close" });
  const closeBox = await close.boundingBox();
  expect(Math.round(closeBox?.width ?? 0)).toBeGreaterThanOrEqual(44);
  expect(Math.round(closeBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
  const title = page.locator("#fw-title");
  const wrapped = await title.evaluate((node) => getComputedStyle(node).whiteSpace !== "nowrap");
  expect(wrapped).toBe(true);
  await page.getByRole("button", { name: "Close" }).click();

  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ index: 2, speed: "regular", payment: "", answers: { Color: "Bay" }, ir: false }));
  }, `stayblz.filing.${HORSE}.${FORM}`);
  await page.reload();
  await expect(page.locator("#file-next-slot").getByRole("button")).toHaveText(/Continue filing/);
  await page.locator("#file-next-slot").getByRole("button").click();
  await page.getByRole("button", { name: "Discard draft" }).click();
  await expect(page.getByRole("alertdialog", { name: "Discard this draft?" })).toBeVisible();
  await page.getByRole("alertdialog", { name: "Discard this draft?" }).getByRole("button", { name: "Discard" }).click();
  const cleared = await page.evaluate((key) => localStorage.getItem(key), `stayblz.filing.${HORSE}.${FORM}`);
  expect(cleared).toBeNull();
  await page.getByRole("button", { name: "Close" }).click();

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
    await page.goto(`/account/horses/${HORSE}/care?panel=send`);
    await expect(page.getByRole("button", { name: "Start ownership claim" })).toBeVisible();
    await expect(page.getByLabel("Or email")).toHaveCount(0);
    await page.screenshot({ path: `${ART}/care-send-${width}.png`, fullPage: true, animations: "disabled" });
    await page.getByRole("button", { name: "Start ownership claim" }).click();
    await expect(page.getByRole("heading", { name: "Claim ownership" })).toBeVisible();
    await page.goto(`/account/horses/${HORSE}/care?panel=transfer`);
    await expect(page.getByRole("link", { name: "Upload registry papers" })).toBeVisible();
    await page.screenshot({ path: `${ART}/care-transfer-${width}.png`, fullPage: true, animations: "disabled" });
    if (width === 390) {
      for (const tab of ["Claim", "Transfer", "Send", "Records", "Access"]) {
        const button = page.locator(".care-tabs").getByRole("button", { name: tab, exact: true });
        const box = await button.boundingBox();
        expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
      }
    }
    await page.goto(`/account/horses/${HORSE}/care?panel=access`);
    await expect(page.locator(".care-skel").first()).toBeVisible();
    await page.screenshot({ path: `${ART}/care-access-skeleton-${width}.png`, animations: "disabled" });
    await expect(page.getByRole("heading", { name: "Who has access" })).toBeVisible();
    await page.goto(`/community/horses/${HORSE}`);
    await expandPapers(page, "Breed confirmation");
    await expandPapers(page, "Filings");
    await expandPapers(page, "Registry forms");
    await expect(page.getByText("Not yet confirmed by registry").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Transfer of Ownership Form" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Stayblz Care · Transfer" })).toBeVisible();
    await page.screenshot({ path: `${ART}/care-profile-${width}.png`, fullPage: true, animations: "disabled" });
  }
});
