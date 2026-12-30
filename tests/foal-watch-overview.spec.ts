import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const STABLE = "33333333-3333-4333-8333-333333333333";
const HORSE = "22222222-2222-4222-8222-222222222222";

test("reproduction overview shows one foal watch for Truge", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: { id: ME, username: "jason", displayName: "Jason Berry", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ reproduction: true, catalogLookup: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Home", role: "owner" }] });
    if (path === "/api/inventory") return json({ items: [{ id: HORSE, horseName: "Truge", ownership: "stable", sex: "mare" }] });
    if (path === "/api/workspace/reproduction/overview") {
      return json({ activeMares: 1, inFoalCount: 1, foalWatchCount: 0, recipCount: 0, frozenEmbryosInStorage: 0 });
    }
    if (path === "/api/workspace/reproduction/mares") {
      return json({ mares: [{ id: "mare-1", memberHorseId: HORSE, horseName: "Truge", ownership: "stable", role: "broodmare", reproductiveStatus: "in_foal", notes: "", inFoalTo: "Rock Your World", breedDates: ["2026-02-18"], conceptionDate: "2026-02-18", expectedFoalingDate: "2027-01-24", foalWatchStartDate: "2027-01-04" }] });
    }
    if (path === "/api/workspace/reproduction/pregnancies") {
      return json({ pregnancies: [{ id: "preg-1", carryingHorseId: HORSE, stallionName: "Rock Your World", conceptionDate: "2026-02-18", expectedFoalingDate: "2027-01-24", foalWatchStartDate: "2027-01-04", breedDates: ["2026-02-18"], status: "in_foal", notes: "" }] });
    }
    if (path === "/api/workspace/reproduction/reminders") {
      return json({ reminders: [{ id: "r-watch", memberHorseId: HORSE, pregnancyId: "preg-1", reminderType: "foal_watch", title: "Truge: foal watch starts", dueAt: "2027-01-04T16:00:00.000Z", status: "pending", notes: "" }] });
    }
    if (path.startsWith("/api/workspace/reproduction/")) return json({ mares: [], recips: [], cycles: [], checks: [], reminders: [], embryoTransfers: [], frozen: [], pregnancies: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
  await mkdir(ART, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction");
  const rows = page.getByRole("button", { name: /foal watch/i });
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Truge");
  await expect(page.getByText("Truge: foal watch starts")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/foal_watch_overview_390.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${ART}/foal_watch_overview_1440.png`, fullPage: true });
});
