import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { mockWorkspace, stableId } from "./workspace-fixture";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: horseId,
  horseName: "Silver Mare",
  ownership: "client",
  clientName: "Riley Client",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "in_foal",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

const WIDTHS = [390, 768, 1280, 1440] as const;
const ARTIFACTS = "/opt/cursor/artifacts";

async function mockBarn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ reproduction: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({ items: [{ id: horseId, horseName: "Silver Mare", sex: "Mare", breed: "Quarter Horse", status: "Breeding", ownership: "client", clientName: "Riley Client" }] });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({
        activeMares: 1,
        maresDueForCheckToday: 0,
        openSyncedRecips: 0,
        activeEmbryoTransfers: 0,
        inFoalCount: 1,
        foalWatchCount: 0,
        frozenEmbryosInStorage: 1,
        upcomingReminders: [],
      });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [mare] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies") return json({ pregnancies: [] });
    if (path === "/api/workspace/reproduction/cycles") return json({ cycles: [] });
    if (path === "/api/workspace/reproduction/checks") return json({ checks: [] });
    if (path === `/api/workspace/reproduction/mares/${horseId}`) {
      return json({
        mare,
        cycles: [],
        checks: [{ id: "chk1", memberHorseId: horseId, checkedAt: "2026-12-20T16:00:00.000Z", checkType: "ultrasound" }],
        pregnancy: {
          id: "preg1",
          memberHorseId: horseId,
          status: "in_foal",
          stallionName: "Mo Town",
          conceptionDate: "2026-03-02",
          expectedFoalingDate: "2027-02-05",
          foalWatchStartDate: "2027-01-16",
        },
      });
    }
    if (path.includes("/media")) return json({ media: [] });
    if (path === "/api/workspace/reproduction/timing-recommendation") {
      return json({
        recommendation: {
          dominantFollicleMm: 35,
          uterineEdemaGrade: 3,
          breedingMethod: "cooled_ai",
          inductionPreference: "deslorelin",
          deslorelin: { administerNow: true, reason: "Follicle is large enough.", expectedOvulationHours: [36, 48] },
          naturalWindow: { open: false, reason: "Wait for a larger follicle.", coverEveryHours: null },
          breedingWindow: { summary: "Breed 24 to 36 hours after Deslorelin.", hoursAfterInduction: [24, 36], hoursAroundOvulation: null },
          nextCheckHours: 24,
          nextCheckReason: "Recheck tomorrow.",
        },
      });
    }
    if (path === "/api/stallions/mine") return json({ stallions: [], access: { allowed: true }, writer: false });
    if (path === "/api/public/stallions") return json({ stallions: [], total: 0, page: 0, more: false });
    if (path === "/api/workspace/reproduction/billing/presets") {
      return json({ presets: [{ id: "palp_ultrasound", label: "Palpation / ultrasound", category: "breeding", unitCents: 7500, description: "Mare palpation and ultrasound" }] });
    }
    if (path === "/api/workspace/reproduction/shares") return json({ shares: [] });
    if (path === "/api/workspace/reproduction/icsi-sessions") return json({ sessions: [] });
    if (path === "/api/workspace/billing/clients") return json({ clients: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") {
      return json({
        items: [{
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          stableId,
          ownership: "stable",
          billingClientId: null,
          clientName: "",
          donorHorseId: horseId,
          donorMareName: "Silver Mare",
          stallionId: null,
          stallionName: "Dash stallion",
          origin: "icsi",
          grade: "1",
          stage: "blastocyst",
          sex: "filly",
          freezeDate: "2026-11-02",
          labName: "North Lab",
          storageFacility: "Barn tank room",
          tankName: "Tank A",
          canister: "2",
          caneCode: "C-14",
          strawId: "S-3",
          status: "in_storage",
          embryoTransferId: null,
          acquisitionCostCents: null,
          notes: "",
          createdAt: "2026-11-02T12:00:00.000Z",
          updatedAt: "2026-11-02T12:00:00.000Z",
        }],
      });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });
}

async function sheetFits(page: Page, dialogName: string) {
  const dialog = page.getByRole("dialog", { name: dialogName });
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const sheet = el.querySelector(".rp-sheet") as HTMLElement | null;
    const labels = Array.from(el.querySelectorAll("label, legend, h2")).map((node) => {
      const rect = (node as HTMLElement).getBoundingClientRect();
      return { text: (node.textContent ?? "").trim(), left: rect.left, right: rect.right, width: rect.width };
    });
    return {
      left: box.left,
      right: box.right,
      width: box.width,
      viewport: window.innerWidth,
      dialogScroll: el.scrollWidth - el.clientWidth,
      sheetScroll: sheet ? sheet.scrollWidth - sheet.clientWidth : 0,
      bodyScroll: (() => {
        const body = el.querySelector(".rp-sheet-body") as HTMLElement | null;
        return body ? body.scrollWidth - body.clientWidth : 0;
      })(),
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      labels,
    };
  });
  expect(metrics.left).toBeGreaterThanOrEqual(-0.5);
  expect(metrics.right).toBeLessThanOrEqual(metrics.viewport + 0.5);
  expect(metrics.width).toBeLessThanOrEqual(metrics.viewport + 0.5);
  expect(metrics.dialogScroll).toBeLessThanOrEqual(1);
  expect(metrics.sheetScroll).toBeLessThanOrEqual(1);
  expect(metrics.bodyScroll).toBeLessThanOrEqual(1);
  expect(metrics.pageOverflow).toBeLessThanOrEqual(1);
  for (const label of metrics.labels) {
    if (!label.text) continue;
    expect(label.left, `${dialogName} clipped "${label.text}"`).toBeGreaterThanOrEqual(8);
    expect(label.right, `${dialogName} overflowed "${label.text}"`).toBeLessThanOrEqual(metrics.viewport - 8);
  }
}

test.describe("reproduction share sheet layout", () => {
  for (const width of WIDTHS) {
    test(`share sheet stays inside the viewport at ${width}px`, async ({ page }) => {
      await mockBarn(page);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(`/workspace/reproduction/mares/${horseId}`);
      await expect(page.getByRole("button", { name: "Share Client Update" })).toBeVisible({ timeout: 20_000 });
      await page.getByRole("button", { name: "Share Client Update" }).click();
      const dialog = page.getByRole("dialog", { name: "Share update with client" });
      await expect(dialog.getByText("Report type", { exact: true })).toBeVisible();
      await expect(dialog.getByText("Barn note", { exact: true })).toBeVisible();
      await expect(dialog.getByText("Recipient name", { exact: true })).toBeVisible();
      await expect(dialog.locator("#rp-share-type")).toHaveValue("update");
      await expect(dialog.getByRole("option", { name: "Barn update" })).toHaveCount(1);
      await sheetFits(page, "Share update with client");
      await expect(dialog).toHaveCSS("opacity", "1");
      mkdirSync(ARTIFACTS, { recursive: true });
      await page.screenshot({ path: `${ARTIFACTS}/repro-share-sheet-${width}.png` });
    });
  }

  test("other reproduction sheets stay inside a 390px phone", async ({ page }) => {
    await mockBarn(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/workspace/reproduction/mares/${horseId}`);
    await expect(page.getByRole("button", { name: "Log mare check" })).toBeVisible({ timeout: 20_000 });

    await page.getByRole("button", { name: "Log mare check" }).click();
    await sheetFits(page, "Log mare check");
    await page.getByRole("dialog", { name: "Log mare check" }).getByRole("button", { name: "Close", exact: true }).first().click();

    await page.getByRole("button", { name: "New cycle" }).click();
    await sheetFits(page, "New cycle");
    await page.getByRole("dialog", { name: "New cycle" }).locator(".rp-sheet-close").click();

    await page.goto("/workspace/reproduction?tab=frozen");
    await expect(page.getByRole("button", { name: "Thaw & Transfer to Recip" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Thaw & Transfer to Recip" }).click();
    await sheetFits(page, "Thaw & Transfer to Recip");
    await expect(page.getByRole("dialog", { name: "Thaw & Transfer to Recip" })).toHaveCSS("opacity", "1");
    await expect(page.locator(".gx-tabbar")).toBeHidden();
    await page.screenshot({ path: `${ARTIFACTS}/repro-transfer-sheet-390.png` });
  });
});
