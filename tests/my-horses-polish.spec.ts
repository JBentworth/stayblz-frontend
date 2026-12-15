import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const MARE = "badf9f51-f27f-4b6b-8fd1-b719c5d1aabe";
const ANONYMITY = "51d93f87-c92e-4fdb-a8d4-660b8410f2ad";
const ART = "/opt/cursor/artifacts";

function horse(id: string, name: string, status: string, year: number, color: string) {
  return {
    id, ownerId: ME, name, breed: "Thoroughbred", sex: "mare", foaledYear: year, color,
    sire: "Dialed In", dam: "Reggae Queen", damSire: "Dynaformer", status, trainer: "", location: "Kentucky", description: "",
    owned: false, registryDocumented: false, mine: true, role: "lead", visibility: "members",
    coverImageId: "", registrationNumber: "", ownershipStatus: "unverified",
    stats: { starts: 4, wins: 1, places: 0, shows: 0, earningsCents: 120000, lastRace: null },
    images: [], records: [], imageCount: 0,
    owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
  };
}

const horses = [
  horse(MARE, "Truge", "breeding", 2014, "Dark bay or brown"),
  horse(ANONYMITY, "Anonymity", "breeding", 2014, "Chestnut"),
  horse("22222222-2222-4222-8222-222222222222", "Holiday", "racing", 2022, "Bay"),
  horse("33333333-3333-4333-8333-333333333333", "Listed", "for_sale", 2016, "Gray"),
  horse("44444444-4444-4444-8444-444444444444", "Pension", "retired", 2008, "Chestnut"),
];
horses[2].dam = "Unknown";
horses[2].damSire = "Unknown";

test("my horses polish: notice, tabs, filters, cards, and file next", async ({ page }) => {
  test.setTimeout(180_000);
  mkdirSync(ART, { recursive: true });
  let releaseHorses: () => void = () => undefined;
  const horsesReady = new Promise<void>((resolve) => { releaseHorses = resolve; });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    Object.defineProperty(Notification, "permission", { configurable: true, get: () => "default" });
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { filingWizard: true, registryDocumentCenter: true, ownershipStates: true } });
    }
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: null, devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === "/api/community/me") {
      return route.fulfill({ json: { person: { id: ME, name: "Demo Owner", headline: "Owner", followers: 2, me: true }, settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: false } } });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      await horsesReady;
      return route.fulfill({ json: { horses, restricted: false } });
    }
    if (path === `/api/community/horses/${MARE}` || path === `/api/community/horses/${ANONYMITY}`) {
      const found = horses.find((row) => row.id === path.split("/").pop());
      return route.fulfill({ json: { horse: { ...found, images: [], records: [], disclaimer: "Stayblz does not establish legal ownership." } } });
    }
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.includes("/registry-documents") && !path.includes("prefill")) {
      return route.fulfill({
        json: {
          breed: "Thoroughbred",
          registry: "JC",
          groups: [{
            category: "registration",
            documents: [
              { key: "jc_live_foal", title: "Live Foal Report", category: "registration", fillable: true, whoSigns: "Owner", fees: [], prefill: { total: 1, filled: 0, missing: [] }, filing: null },
              { key: "jc_registration", title: "Registration Application", category: "registration", fillable: true, whoSigns: "Owner", fees: [], prefill: { total: 1, filled: 0, missing: [] }, filing: null },
            ],
          }],
        },
      });
    }
    if (path.includes("/records")) return route.fulfill({ json: { records: [] } });
    if (path.endsWith("/documents") || path.includes("/papers") || path.includes("/filings") || path.includes("/transfers") || path.includes("/providers") || path.includes("/activity") || path.includes("/registry-inbox")) {
      return route.fulfill({ json: { documents: [], filings: [], papers: [], providers: [], activity: [], address: "reg-demo@stayblz-app.com" } });
    }
    if (path === `/api/horses/${MARE}/care`) return route.fulfill({ json: { role: "lead", access: "owner", canWrite: true, canTransfer: false, canSend: false, canClaim: true, horse: { id: MARE, name: "Truge", breed: "Thoroughbred" } } });
    return route.fulfill({ json: {} });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/horses");
  await expect(page.locator(".cm-skeleton").first()).toBeVisible();
  await expect(page.locator(".cm-horse")).toHaveCount(0);
  releaseHorses();
  await expect(page.getByRole("link", { name: "Truge", exact: true })).toBeVisible();
  const trugeCard = page.locator(".cm-horse").filter({ hasText: "Truge" });
  await expect(trugeCard.locator(".cm-horse-body")).toContainText("Truge");
  await expect(trugeCard.locator(".cm-horse-body")).toContainText("12 yrs");
  await expect(trugeCard.locator(".cm-horse-body")).toContainText("Dark bay or brown");
  await expect(trugeCard.locator(".cm-status")).toHaveText("Breeding");
  await expect(trugeCard.locator(".cm-ped-lines")).toContainText("Dialed In");
  await expect(trugeCard.locator(".cm-ped-lines")).toContainText("Reggae Queen");
  await expect(trugeCard.locator(".cm-ped-lines")).toContainText("Dynaformer");
  await expect(trugeCard.getByRole("link", { name: "File next" })).toHaveCount(0);
  await expect(trugeCard.getByRole("link", { name: "Care" })).toHaveCount(0);
  await expect(trugeCard).not.toContainText("Not yet confirmed");
  const anonymityCard = page.locator(".cm-horse").filter({ hasText: "Anonymity" });
  await expect(anonymityCard.locator(".cm-horse-body")).toContainText("12 yrs");
  await expect(anonymityCard.locator(".cm-horse-body")).toContainText("Chestnut");
  await expect(anonymityCard.locator(".cm-status")).toHaveText("Breeding");
  const holidayCard = page.locator(".cm-horse").filter({ hasText: "Holiday" });
  await expect(holidayCard.locator(".cm-ped-lines")).toContainText("Dialed In");
  await expect(holidayCard.locator(".cm-ped-lines")).not.toContainText("Unknown");
  await expect(holidayCard.locator(".cm-ped-lines p")).toHaveCount(1);

  const note = page.locator("#page-note-slot .page-note");
  await expect(note).toContainText("Turn on notifications for messages, calls and horses.", { timeout: 12_000 });
  await expect(note).not.toContainText("Hear about messages");
  const dismiss = note.getByRole("button", { name: "Dismiss" });
  const box = await dismiss.boundingBox();
  expect(Math.round(box?.width ?? 0)).toBeGreaterThanOrEqual(44);
  expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);

  const tabs = page.getByRole("navigation", { name: "Account sections" });
  await expect(tabs).toHaveClass(/is-segments/);
  for (const label of ["Profile", "Security", "Notifications", "Preferences"]) {
    const tab = tabs.getByRole("link", { name: label });
    await expect(tab).toBeVisible();
    const tabBox = await tab.boundingBox();
    expect(Math.round(tabBox?.height ?? 0)).toBeGreaterThanOrEqual(44);
  }
  const gap = await tabs.evaluate((el) => parseFloat(getComputedStyle(el).marginBottom));
  expect(gap).toBeLessThanOrEqual(12);

  const row = page.locator(".cm-section-head .cm-seg");
  for (const name of ["All", "Racing", "Breeding", "For sale", "Retired", "Training"]) {
    const button = row.getByRole("button", { name, exact: true });
    await expect(button).toHaveText(name);
    const clipped = await button.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(clipped, name).toBeLessThanOrEqual(1);
  }
  const rowOverflow = await row.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(rowOverflow).toBeLessThanOrEqual(1);

  const firstCard = trugeCard;
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${ART}/my-horses-top-${width}.png`, fullPage: false });
    await firstCard.scrollIntoViewIfNeeded();
    const nameBox = await firstCard.getByRole("link", { name: "Truge", exact: true }).boundingBox();
    expect(nameBox?.height ?? 0).toBeGreaterThan(10);
    expect(nameBox?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect((nameBox?.y ?? 9999) + (nameBox?.height ?? 0)).toBeLessThan(width < 800 ? 844 : 1000);
    await page.screenshot({ path: `${ART}/my-horses-${width}.png`, fullPage: false });
    const rowHeights = await page.locator(".cm-horse").evaluateAll((nodes) => {
      const rows = new Map<number, number[]>();
      for (const node of nodes) {
        const box = node.getBoundingClientRect();
        const key = Math.round(box.top);
        const list = rows.get(key) ?? [];
        list.push(Math.round(box.height));
        rows.set(key, list);
      }
      return [...rows.values()];
    });
    for (const heights of rowHeights) {
      if (heights.length < 2) continue;
      expect(Math.max(...heights) - Math.min(...heights), `card heights at ${width}`).toBeLessThanOrEqual(1);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${MARE}`);
  await expect(page.locator(".cm-horse-sub")).toHaveText("Thoroughbred · 12 yrs · Dark bay or brown");
  await expect(page.locator(".cm-status")).toHaveText("Breeding");
  await expect(page.getByRole("link", { name: "Care" })).toBeVisible();
  await expect(page.locator("#file-next-slot")).toContainText("File next");
  await page.locator(".cm-horse-identity").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await expect(page.getByRole("heading", { name: "Truge", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Care" })).toBeVisible();
  await page.screenshot({ path: `${ART}/my-horses-truge-profile-390.png` });
  await page.goto(`/community/horses/${ANONYMITY}`);
  await expect(page.locator(".cm-horse-sub")).toHaveText("Thoroughbred · 12 yrs · Chestnut");
  await expect(page.locator(".cm-status")).toHaveText("Breeding");
  await page.goto(`/account/horses/${MARE}/care?panel=records`);
  const health = page.locator(".care-kinds button[data-kind='health']");
  await expect(health).toBeVisible();
  await expect.poll(async () => (await health.innerText()).replace(/\s+/g, " ").trim()).toBe("Health cert.");
  await page.screenshot({ path: `${ART}/my-horses-records-390.png` });
});
