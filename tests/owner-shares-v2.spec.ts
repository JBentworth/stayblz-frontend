import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { mockWorkspace, stableId } from "./workspace-fixture";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: horseId,
  horseName: "Bakers Kait",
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

const compose = {
  example: true,
  summary: "Day 309 of 340, in foal to Mo Town, foal watch starts Jan 10",
  autoUpdateOwners: true,
  recipients: [
    { id: "own1", name: "Kayson Turner", email: "kayson@example.test", phone: "8015550101", source: "owner", ownershipPercent: 60 },
    { id: "own2", name: "Mae Owner", email: "mae@example.test", phone: "", source: "co_owner", ownershipPercent: 40 },
    { id: "bill1", name: "Riley Client", email: "riley@example.test", phone: "8015550199", source: "billed_client", ownershipPercent: null },
  ],
  sections: [
    { id: "foaling_countdown", label: "Foaling countdown", available: true, selected: true },
    { id: "mare_checks", label: "Mare checks", available: true, selected: true },
    { id: "ultrasounds", label: "Ultrasounds", available: true, selected: true },
    { id: "vet_visits", label: "Vet visits", available: true, selected: true },
    { id: "farrier_visits", label: "Farrier visits", available: false, selected: false },
    { id: "care_log", label: "Care log", available: true, selected: true },
    { id: "photos", label: "Photos", available: true, selected: true },
    { id: "notes", label: "Notes", available: true, selected: true },
    { id: "race_results", label: "Race results", available: false, selected: false },
  ],
};

const pastShare = {
  id: "share1",
  memberHorseId: horseId,
  billingClientId: null,
  reportType: "pregnancy_report",
  title: "Bakers Kait update",
  customNote: compose.summary,
  includedCheckIds: [],
  includedMediaIds: [],
  pregnancyId: "preg1",
  foalingRecordId: null,
  recipientName: "Kayson Turner",
  recipientEmail: "kayson@example.test",
  recipientPhone: "8015550101",
  sentVia: "both",
  sentAt: "2026-12-28T12:00:00.000Z",
  expiresAt: null,
  revokedAt: null,
  viewCount: 3,
  active: true,
  sharePath: "/repro/share/example-token",
  createdAt: "2026-12-28T12:00:00.000Z",
  recipients: [
    {
      id: "own1",
      name: "Kayson Turner",
      email: "kayson@example.test",
      phone: "8015550101",
      deliveryStatus: "sent",
      firstViewedAt: "2026-12-30T13:40:00.000Z",
      lastViewedAt: "2026-12-30T15:10:00.000Z",
      viewCount: 3,
      sentAt: "2026-12-28T12:00:00.000Z",
    },
    {
      id: "own2",
      name: "Mae Owner",
      email: "mae@example.test",
      phone: "",
      deliveryStatus: "sent",
      firstViewedAt: null,
      viewCount: 0,
      sentAt: "2026-12-28T12:00:00.000Z",
      lastRemindedAt: null,
    },
  ],
};

async function mockBarn(page: Page, features: Record<string, unknown>) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json(features);
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({ items: [{ id: horseId, horseName: "Bakers Kait", sex: "Mare", breed: "Quarter Horse", status: "Breeding" }] });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({
        activeMares: 1, maresDueForCheckToday: 0, openSyncedRecips: 0, activeEmbryoTransfers: 0,
        inFoalCount: 1, foalWatchCount: 1, frozenEmbryosInStorage: 0, upcomingReminders: [],
      });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [mare] });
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
          conceptionDate: "2026-02-24",
          expectedFoalingDate: "2027-01-30",
          foalWatchStartDate: "2027-01-10",
        },
      });
    }
    if (path.includes("/media")) return json({ media: [{ id: "img1", checkId: "chk1", memberHorseId: horseId, fileName: "scan.jpg", contentType: "image/jpeg", sizeBytes: 12, createdAt: "2026-12-20T16:00:00.000Z", url: "" }] });
    if (path === "/api/workspace/reproduction/shares/compose") return json(compose);
    if (path === "/api/workspace/reproduction/shares") {
      if (route.request().method() === "POST") {
        return json({ share: pastShare, sharePath: pastShare.sharePath, emailSent: true, smsSent: true });
      }
      return json({ shares: [pastShare] });
    }
    if (path.endsWith("/remind")) {
      return json({
        share: {
          ...pastShare,
          recipients: pastShare.recipients.map((person) =>
            person.id === "own2" ? { ...person, lastRemindedAt: "2026-12-30T18:00:00.000Z" } : person,
          ),
        },
      });
    }
    if (path.endsWith("/share-settings")) return json({ autoUpdateOwners: true });
    if (path === "/api/notifications/settings") {
      return json({
        settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, ownerShareViews: true, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
        categories: [],
        push: { available: false, publicKey: null },
      });
    }
    if (path === "/api/notifications/alerts") {
      return json({
        items: [{
          id: "alert-share-1",
          kind: "owner_share_view",
          chatKind: null,
          chatId: null,
          messageId: null,
          stableId,
          actorId: null,
          actorName: "Kayson Turner",
          title: "Kayson Turner viewed Bakers Kait update",
          group: false,
          body: "Kayson Turner viewed Bakers Kait update",
          emoji: null,
          attachment: null,
          count: 1,
          link: `/workspace/reproduction/mares/${horseId}`,
          category: "owner_share_views",
          at: "2026-12-30T13:40:00.000Z",
          read: false,
        }],
        unread: 1,
      });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 1, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path === "/api/workspace/billing/clients") return json({ clients: [] });
    return json({});
  });
}

test("owner shares v2 stays off unless the server flag is exactly on", async ({ page }) => {
  await mockBarn(page, { reproduction: true, ownerSharesV2: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/workspace/reproduction/mares/${horseId}`);
  await page.getByRole("button", { name: "Share Client Update" }).click();
  await expect(page.getByRole("dialog", { name: "Share update with client" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Recipient name")).toBeVisible();
  await expect(page.getByText("Example data")).toHaveCount(0);
});

test.describe("owner shares v2", () => {
  for (const width of WIDTHS) {
    test(`share sheet with example data at ${width}px`, async ({ page }) => {
      await mockBarn(page, { reproduction: true, ownerSharesV2: "on" });
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(`/workspace/reproduction/mares/${horseId}`);
      await expect(page.getByRole("button", { name: "Share Client Update" })).toBeVisible({ timeout: 20_000 });
      await page.getByRole("button", { name: "Share Client Update" }).click();
      const dialog = page.getByRole("dialog", { name: "Share update with owners" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("Example data")).toBeVisible();
      await expect(dialog.getByLabel("Summary")).toHaveValue(/Day 309 of 340/);
      await expect(dialog.getByRole("listitem").filter({ hasText: "Kayson Turner" }).first()).toBeVisible();
      await expect(dialog.getByRole("listitem").filter({ hasText: "Mae Owner" }).first()).toBeVisible();
      await expect(dialog.getByRole("listitem").filter({ hasText: "Riley Client" }).first()).toBeVisible();
      await expect(dialog.getByText("Foaling countdown")).toBeVisible();
      await expect(dialog.getByText("Farrier visits")).toHaveCount(0);
      await expect(dialog.getByText("No checks yet.")).toHaveCount(0);
      await expect(dialog.getByText("Seen by Kayson · 6:40 AM")).toBeVisible();
      await expect(dialog.getByText("Not opened yet")).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Remind" })).toBeVisible();
      await dialog.getByText("Seen by Kayson · 6:40 AM").click();
      await expect(dialog.getByText("3 views")).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      mkdirSync(ARTIFACTS, { recursive: true });
      await expect(dialog).toHaveCSS("opacity", "1");
      await dialog.locator(".rp-sheet-body").evaluate((el) => {
        el.scrollTop = 0;
      });
      await page.screenshot({ path: `${ARTIFACTS}/owner-shares-v2-${width}.png` });
      await dialog.locator(".rp-sheet-body").evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await page.screenshot({ path: `${ARTIFACTS}/owner-shares-v2-${width}-past.png` });
    });
  }

  test("remind, settings toggle, and grouped bell view", async ({ page }) => {
    await mockBarn(page, { reproduction: true, ownerSharesV2: "on" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/workspace/reproduction/mares/${horseId}`);
    await page.getByRole("button", { name: "Share Client Update" }).click();
    const dialog = page.getByRole("dialog", { name: "Share update with owners" });
    await dialog.getByRole("button", { name: "Remind" }).click();
    await expect(dialog.getByRole("button", { name: "Reminded" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Close", exact: true }).first().click();

    await page.goto("/account/notifications");
    await expect(page.getByRole("heading", { name: "Owner shares" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByLabel("Owner share views")).toBeVisible();

    await page.getByRole("button", { name: /Notifications/ }).click();
    await expect(page.getByRole("button", { name: /Kayson Turner viewed Bakers Kait update/ })).toBeVisible();
  });
});
