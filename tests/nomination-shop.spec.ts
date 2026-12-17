import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const member = {
  id: USER,
  username: "owner",
  displayName: "Example Owner",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Example", lastName: "Owner" },
  preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

const races = [
  {
    id: "sw-futurity",
    name: "2027 Sweetwater Downs QH Futurity",
    year: 2027,
    state: "WY",
    distance: "350 yards",
    raceDateStart: null,
    purseCents: 15000000,
    eligibility: { breed: "quarter_horse", sexes: [], ageMin: 2, ageMax: 2, summary: "2-year-olds" },
    track: { id: "sw", name: "Sweetwater Downs", slug: "sweetwater-downs", state: "WY" },
    nextDueOn: "2026-12-15",
    nextLabel: "Nomination",
    nextAmountCents: 20000,
    nextDeadline: { id: "d-nom", kind: "original_nomination", label: "Nomination", dueOn: "2026-12-15", amountCents: 20000 },
    deadlines: [
      { id: "d-nom", kind: "original_nomination", label: "Nomination", dueOn: "2026-12-15", amountCents: 20000, viewerStatus: "paid_manual" },
      { id: "d-sus", kind: "sustaining", label: "Sustaining payment", dueOn: "2027-03-01", amountCents: 30000 },
      { id: "d-entry", kind: "entry_fee", label: "Entry fee", dueOn: "2027-06-01", amountCents: null },
    ],
  },
  {
    id: "sw-derby",
    name: "2027 Sweetwater Downs Derby",
    year: 2027,
    state: "WY",
    eligibility: { breed: "quarter_horse", sexes: [], ageMin: 3, ageMax: 3 },
    track: { id: "sw", name: "Sweetwater Downs", slug: "sweetwater-downs", state: "WY" },
    nextDeadline: { id: "d-derby", kind: "original_nomination", label: "Nomination", dueOn: "2027-01-10", amountCents: 25000 },
    deadlines: [{ id: "d-derby", kind: "original_nomination", label: "Nomination", dueOn: "2027-01-10", amountCents: 25000 }],
  },
];

test("the shop leads with the race for the active filters", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true, nominationManualPayments: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/filters") return json({ states: [{ state: "WY", count: 2 }], tracks: [], unmapped: [] });
    if (path === "/api/nominations/races") return json({ races, total: races.length });
    if (path === "/api/nominations/my-schedule") return json({ schedule: [] });
    if (path === "/api/nominations/upcoming-payments") return json({ payments: [], totalCents: 0, hiddenAmounts: 0 });
    return json({});
  });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=shop&breed=quarter_horse&state=WY&track=sweetwater-downs");
  await expect(page.getByRole("heading", { name: "2027 Sweetwater Downs QH Futurity" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sweetwater Downs", exact: true })).toBeVisible();
  await expect(page.getByText("2027 dates not announced yet").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Watch on STAYBLZ TV" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Official live stream" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Futurity", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Derby", exact: true })).toBeVisible();
  await expect(page.getByText("Race date TBA").first()).toBeVisible();
  await expect(page.getByText("350 yards")).toBeVisible();
  await expect(page.getByText("2-year-old Quarter Horses")).toBeVisible();
  await expect(page.getByText(/Purse \$150,000/)).toBeVisible();
  await expect(page.getByText(/Due now: \$200 by/)).toBeVisible();
  await expect(page.getByText("Next: Nomination").first()).toBeVisible();
  const derby = page.locator(".nom-shop-card", { hasText: "2027 Sweetwater Downs Derby" });
  await expect(derby).not.toContainText("Purse");
  await expect(derby).not.toContainText("yards");
  await expect(page.getByRole("button", { name: "Remove Wyoming" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Sweetwater Downs" })).toBeVisible();
  await page.getByRole("button", { name: "See payment schedule" }).first().click();
  await expect(page.getByText("Paid by you")).toBeVisible();
  await expect(page.getByText("Entry fee")).toBeVisible();
  await expect(page.locator(".nom-shop-schedule li", { hasText: "Entry fee" })).not.toContainText("$");
  await page.addStyleTag({ content: ".gx-tabbar { display: none !important; }" });
  await page.locator(".nom-stakes").screenshot({ path: "/opt/cursor/artifacts/shop-sweetwater-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".nom-stakes").screenshot({ path: "/opt/cursor/artifacts/shop-sweetwater-1280.png" });
  await page.getByRole("link", { name: "Nominate a horse" }).first().click();
  await expect(page).toHaveURL(/\/nominations\/races\/sw-futurity\/pay\?deadlineId=d-nom/);
});
