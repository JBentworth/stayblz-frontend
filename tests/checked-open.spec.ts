import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const STABLE = "33333333-3333-4333-8333-333333333333";
const HORSE = "22222222-2222-4222-8222-222222222222";
const OPEN_HORSE = "44444444-4444-4444-8444-444444444444";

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
        { id: "preg-open", carryingHorseId: OPEN_HORSE, stallionName: "Panther Island", conceptionDate: "2026-05-07", expectedFoalingDate: "2027-04-12", foalWatchStartDate: "2027-03-23", status: "open", notes: "", updatedAt: "2026-12-30T18:00:00.000Z" },
      ];
      pregnancies.unshift({
        id: "preg-1",
        carryingHorseId: HORSE,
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
  await page.screenshot({ path: `${ART}/checked_open_add_check_390.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${ART}/checked_open_add_check_1440.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Result", { exact: true }).selectOption("open");
  await page.getByRole("button", { name: "Save check" }).click();
  await expect(page.getByRole("heading", { name: "Mark Preview Mare open?" })).toBeVisible();
  await page.screenshot({ path: `${ART}/checked_open_confirm_390.png`, fullPage: true });
  await page.getByRole("button", { name: "Mark open" }).click();
  await expect(page.getByText("checked open")).toBeVisible();

  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open mares" })).toBeVisible();
  await expect(page.locator("strong", { hasText: "Open Mare" })).toBeVisible();
  await expect(page.locator("strong", { hasText: "Preview Mare" })).toBeVisible();
  await expect(page.getByText("In foal to Panther Island")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/checked_open_mares_390.png`, fullPage: true });
  await page.getByRole("button", { name: "Start breeding" }).first().click();
  await expect(page.getByRole("heading", { name: "Start breeding" })).toBeVisible();
  await page.screenshot({ path: `${ART}/checked_open_start_breeding_390.png`, fullPage: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open mares" })).toBeVisible();
  await page.screenshot({ path: `${ART}/checked_open_mares_1440.png`, fullPage: true });
  await page.getByRole("button", { name: "Start breeding" }).first().click();
  await expect(page.getByRole("heading", { name: "Start breeding" })).toBeVisible();
  await page.screenshot({ path: `${ART}/checked_open_start_breeding_1440.png`, fullPage: true });
});
