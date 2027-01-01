import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

test("the workspace overview shows live barn, billing, and stakes", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationsHub: true, bankLink: true, aiCollections: true, sms: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/inventory") {
      return json({
        items: [
          { id: "h1", horseName: "Fast Colt", breed: "Quarter Horse", status: "In training", trainer: { stall: "12", trainerNotes: "Gate work" } },
          { id: "h2", horseName: "Night Owl", breed: "Quarter Horse", status: "Active" },
        ],
      });
    }
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Supreme Q Racing",
        clients: 3,
        invoices: { drafts: 0, open: 2, openTotal: 45000, overdue: 1, overdueTotal: 25000, paid30: 120000 },
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        recentPayments: [],
        settings: { mode: "test", fees: {}, payoutDelayDays: 2 },
        merchant: { status: "active" },
      });
    }
    if (path === "/api/workspace/billing/invoices") {
      return json({
        invoices: [{ id: "inv1", number: "BR-1042", due: 25000, billTo: { name: "Joe Jones" }, status: "open" }],
      });
    }
    if (path === "/api/nominations/my-schedule") {
      return json({
        items: [{ deadlineId: "d1", raceId: "r1", raceName: "Dash for Cash", trackName: "Los Alamitos", dueOn: "2026-12-29", label: "Payment", passed: false }],
      });
    }
    if (path === "/api/billing/overview") return json({ methods: [{ id: "m1" }], settings: { mode: "test", enforcePaywalls: false } });
    return json({});
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Horses in barn/ })).toContainText("2");
  await expect(page.locator("#stable-activity").getByRole("link", { name: "2 Horses in stable" })).toBeVisible();
  await expect(page.getByText("1 with a trainer record")).toBeVisible();
  await expect(page.getByText("BR-1042 is overdue")).toBeVisible();
  await expect(page.getByRole("link", { name: "Record payment" })).toBeVisible();
  await expect(page.getByText("Expense and profit tracking is on.")).toBeVisible();
  await expect(page.getByText("Texting is on.")).toBeVisible();
  for (const width of [1440, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: "/opt/cursor/artifacts/workspace-overview-1280.png", fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const narrow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(narrow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "/opt/cursor/artifacts/workspace-overview-390.png", fullPage: true });
});
