import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const STABLE = "33333333-3333-4333-8333-333333333333";
const HORSE = "22222222-2222-4222-8222-222222222222";
const OPEN_HORSE = "44444444-4444-4444-8444-444444444444";

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function sheetFits(page: Page, name: string) {
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS("opacity", "1");
  await expect.poll(async () => dialog.evaluate((el) => {
    const transform = getComputedStyle(el).transform;
    return transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)";
  })).toBe(true);
  const metrics = await dialog.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const fields = Array.from(el.querySelectorAll("input, select, textarea, button")).map((node) => {
      const rect = (node as HTMLElement).getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
    });
    return {
      left: box.left,
      right: box.right,
      width: box.width,
      bottom: box.bottom,
      viewport: window.innerWidth,
      height: window.innerHeight,
      fields,
    };
  });
  expect(metrics.left).toBeGreaterThanOrEqual(-0.5);
  expect(metrics.right).toBeLessThanOrEqual(metrics.viewport + 0.5);
  expect(metrics.width).toBeLessThanOrEqual(metrics.viewport + 0.5);
  expect(metrics.bottom).toBeLessThanOrEqual(metrics.height + 0.5);
  for (const field of metrics.fields) {
    expect(field.left).toBeGreaterThanOrEqual(0);
    expect(field.right).toBeLessThanOrEqual(metrics.viewport + 0.5);
    expect(field.bottom).toBeLessThanOrEqual(metrics.height + 0.5);
  }
  await noSidewaysScroll(page);
}

test("checked open closes the preview pregnancy and lists the open mare", async ({ page }) => {
  let pregnancyStatus = "in_foal";
  let mareStatus = "in_foal";
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: { id: ME, username: "jason", displayName: "Jason Berry", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ reproduction: true, pregnancyCheckedOpen: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Home", role: "owner" }] });
    if (path === "/api/inventory") {
      return json({ items: [
        { id: HORSE, horseName: "Preview Mare", ownership: "stable", sex: "mare" },
        { id: OPEN_HORSE, horseName: "Open Mare", ownership: "stable", sex: "mare" },
      ] });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({ activeMares: 2, inFoalCount: pregnancyStatus === "in_foal" ? 1 : 0, foalWatchCount: 0, recipCount: 0, frozenEmbryosInStorage: 0 });
    }
    if (path === "/api/workspace/reproduction/mares") {
      return json({ mares: [
        { id: "mare-1", memberHorseId: HORSE, horseName: "Preview Mare", ownership: "stable", role: "broodmare", reproductiveStatus: mareStatus, notes: "", inFoalTo: "Panther Island", breedDates: ["2026-05-07"], conceptionDate: "2026-05-07", expectedFoalingDate: "2027-04-12", foalWatchStartDate: "2027-03-23" },
        { id: "mare-2", memberHorseId: OPEN_HORSE, horseName: "Open Mare", ownership: "stable", role: "broodmare", reproductiveStatus: "open", notes: "" },
      ] });
    }
    if (path === "/api/workspace/reproduction/pregnancies") {
      const pregnancies = [
        { id: "preg-open", carryingHorseId: OPEN_HORSE, stallionId: null, stallionName: "Panther Island", conceptionDate: "2026-05-07", expectedFoalingDate: "2027-04-12", foalWatchStartDate: "2027-03-23", status: "open", notes: "", updatedAt: "2026-12-30T18:00:00.000Z" },
      ];
      pregnancies.unshift({
        id: "preg-1",
        carryingHorseId: HORSE,
        stallionId: null,
        stallionName: "Panther Island",
        conceptionDate: "2026-05-07",
        expectedFoalingDate: "2027-04-12",
        foalWatchStartDate: "2027-03-23",
        status: pregnancyStatus,
        notes: "",
        updatedAt: pregnancyStatus === "open" ? "2026-12-30T18:00:00.000Z" : "2026-05-07T18:00:00.000Z",
      });
      return json({ pregnancies });
    }
    if (path === `/api/workspace/reproduction/mares/${HORSE}`) {
      return json({
        mare: { id: "mare-1", memberHorseId: HORSE, horseName: "Preview Mare", ownership: "stable", role: "broodmare", reproductiveStatus: mareStatus, notes: "", inFoalTo: "Panther Island", breedDates: ["2026-05-07"], conceptionDate: "2026-05-07", expectedFoalingDate: "2027-04-12" },
        cycles: [],
        checks: [],
        pregnancy: pregnancyStatus === "in_foal" ? { id: "preg-1", carryingHorseId: HORSE, stallionName: "Panther Island", conceptionDate: "2026-05-07", expectedFoalingDate: "2027-04-12", foalWatchStartDate: "2027-03-23", status: "in_foal", notes: "", updatedAt: "2026-05-07T18:00:00.000Z" } : null,
        pregnancyHistory: pregnancyStatus === "open" ? [{ id: "preg-1", carryingHorseId: HORSE, stallionName: "Panther Island", conceptionDate: "2026-05-07", expectedFoalingDate: "2027-04-12", foalWatchStartDate: "2027-03-23", status: "open", notes: "", updatedAt: "2026-12-30T18:00:00.000Z" }] : [],
      });
    }
    if (path === "/api/workspace/reproduction/checks" && method === "POST") {
      pregnancyStatus = "open";
      mareStatus = "open";
      return route.fulfill({ status: 201, json: { check: { id: "check-1", pregnancyStatus: "open" } } });
    }
    if (path === "/api/workspace/reproduction/cycles" && method === "POST") {
      return route.fulfill({ status: 201, json: { cycle: { id: "cycle-1" } } });
    }
    if (path === `/api/workspace/reproduction/mares/${OPEN_HORSE}` && method === "PATCH") {
      return json({ mare: { id: "mare-2", memberHorseId: OPEN_HORSE, reproductiveStatus: "bred" } });
    }
    if (path.startsWith("/api/workspace/reproduction/")) return json({ mares: [], recips: [], cycles: [], checks: [], reminders: [], embryoTransfers: [], frozen: [], pregnancies: [], media: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/stallions")) return json({ stallions: [] });
    return json({});
  });

  await mkdir(ART, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/workspace/reproduction/mares/${HORSE}`);
  await page.getByRole("button", { name: "Add check" }).click();
  await expect(page.getByRole("heading", { name: "Add check" })).toBeVisible();
  await page.getByLabel("Result", { exact: true }).selectOption("open");
  await expect(page.getByText("This closes the pregnancy to Panther Island and removes her from the foaling list and foal watch. It stays in her history.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save as open" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mark Preview Mare open?" })).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await sheetFits(page, "Add check");
  await page.screenshot({ path: `${ART}/checked_open_v2_add_check_390.png` });

  await page.setViewportSize({ width: 768, height: 1024 });
  await sheetFits(page, "Add check");
  await page.setViewportSize({ width: 1440, height: 900 });
  await sheetFits(page, "Add check");
  await page.screenshot({ path: `${ART}/checked_open_v2_add_check_1440.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Save as open" }).click();
  await expect(page.getByText("checked open")).toBeVisible();

  await page.goto("/workspace/reproduction?tab=foaling");
  const openMares = page.getByRole("heading", { name: /Open mares/ });
  const openForm = page.getByRole("heading", { name: "Open a pregnancy" });
  await expect(openMares).toBeVisible();
  await expect(openForm).toBeVisible();
  const order = await page.evaluate(() => {
    const mares = document.getElementById("rp-open-mares");
    const form = document.querySelector(".rp-foaling-open");
    if (!mares || !form) return false;
    return Boolean(mares.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(order).toBe(true);
  await expect(page.locator("strong", { hasText: "Open Mare" })).toBeVisible();
  await expect(page.locator("strong", { hasText: "Preview Mare" })).toBeVisible();
  await expect(page.getByText("In foal to Panther Island")).toHaveCount(0);
  await noSidewaysScroll(page);
  const lastBreed = page.getByRole("button", { name: "Start breeding" }).last();
  await lastBreed.scrollIntoViewIfNeeded();
  const lastBreedBox = await lastBreed.boundingBox();
  const tabBox = await page.locator(".gx-tabbar").boundingBox();
  if (lastBreedBox && tabBox) expect(lastBreedBox.y + lastBreedBox.height).toBeLessThanOrEqual(tabBox.y + 0.5);
  await page.screenshot({ path: `${ART}/checked_open_v2_mares_390.png` });
  const stallion = page.locator("#rp-preg-sire");
  await stallion.scrollIntoViewIfNeeded();
  const stallionBox = await stallion.boundingBox();
  const orb = page.locator(".ai-orb");
  if (stallionBox && await orb.count()) {
    const orbBox = await orb.boundingBox();
    if (orbBox) {
      const overlaps = stallionBox.x < orbBox.x + orbBox.width
        && stallionBox.x + stallionBox.width > orbBox.x
        && stallionBox.y < orbBox.y + orbBox.height
        && stallionBox.y + stallionBox.height > orbBox.y;
      expect(overlaps).toBe(false);
    }
  }

  await page.getByRole("button", { name: "Start breeding" }).first().click();
  await expect(page.getByRole("heading", { name: "Start breeding" })).toBeVisible();
  await expect(page.locator("#rp-open-breed-sire")).toHaveValue("Panther Island");
  await sheetFits(page, "Start breeding");
  await expect(page.locator(".gx-tabbar")).toBeHidden();
  await page.screenshot({ path: `${ART}/checked_open_v2_start_breeding_390.png` });

  await page.setViewportSize({ width: 768, height: 1024 });
  await sheetFits(page, "Start breeding");
  await page.locator(".rp-sheet-close").click();
  await noSidewaysScroll(page);
  await expect(page.getByRole("heading", { name: /Open mares/ })).toBeVisible();
  await expect(page.locator("#rp-preg-sire")).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: /Open mares/ })).toBeVisible();
  await noSidewaysScroll(page);
  await page.screenshot({ path: `${ART}/checked_open_v2_mares_1440.png` });
  await page.getByRole("button", { name: "Start breeding" }).first().click();
  await expect(page.getByRole("heading", { name: "Start breeding" })).toBeVisible();
  await expect(page.locator("#rp-open-breed-sire")).toHaveValue("Panther Island");
  await sheetFits(page, "Start breeding");
  await page.screenshot({ path: `${ART}/checked_open_v2_start_breeding_1440.png` });
});
