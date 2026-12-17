import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HORSE = "02cb2eb3-4d08-4667-829e-3e1d594ca5c7";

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

const rows = [
  {
    horseId: HORSE,
    horseName: "Test Horse",
    raceId: "brasher",
    raceName: "Wayne Brasher Memorial",
    trackName: "Turf Paradise AZQRA",
    deadlineId: "d-sus",
    kind: "sustaining",
    title: "Sustaining #1",
    amountCents: 25000,
    dueOn: "2027-01-15",
    daysLeft: 29,
    status: "due",
    reminder: { enabled: true, days: [14, 7, 2] },
  },
  {
    horseId: HORSE,
    horseName: "Test Horse",
    raceId: "brasher",
    raceName: "Wayne Brasher Memorial",
    trackName: "Turf Paradise AZQRA",
    deadlineId: "d-nom",
    kind: "original_nomination",
    title: "Nomination",
    amountCents: 20000,
    dueOn: "2026-10-01",
    daysLeft: -77,
    status: "paid_stayblz",
    reminder: null,
  },
  {
    horseId: HORSE,
    horseName: "Test Horse",
    raceId: "futurity",
    raceName: "AQRA Futurity",
    trackName: "Turf Paradise AZQRA",
    deadlineId: "d-entry",
    kind: "entry_fee",
    title: "Entry",
    amountCents: 50000,
    dueOn: "2027-06-01",
    daysLeft: 166,
    status: "not_eligible",
    reminder: null,
  },
];

test("a selected horse's reminders name the stakes, installment, and deadline", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/my-schedule") return json({ schedule: [] });
    if (path === "/api/nominations/upcoming-payments") return json({ payments: [], totalCents: 0, hiddenAmounts: 0 });
    if (path === "/api/nominations/reminder-board") return json({ rows });
    if (path === "/api/nominations/filters") return json({ states: [], tracks: [], unmapped: [] });
    if (path === "/api/nominations/races") return json({ races: [], total: 0 });
    return json({});
  });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(`/nominations?tab=reminders&horse=${HORSE}&breed=quarter_horse&track=turf-paradise-azqra`);
  await expect(page.getByText("Reminders for upcoming nomination payments. We'll notify you before each deadline.")).toBeVisible();
  const sustaining = page.locator(".nom-remind-row", { hasText: "Sustaining #1" });
  await expect(sustaining.getByText("Wayne Brasher Memorial")).toBeVisible();
  await expect(sustaining).toContainText("Turf Paradise AZQRA");
  await expect(sustaining).toContainText("$250.00");
  await expect(sustaining).toContainText("29 days left");
  const toggle = sustaining.getByRole("switch", { name: "Reminder for Wayne Brasher Memorial Sustaining #1" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(sustaining.getByRole("button", { name: "14 days" })).toHaveAttribute("aria-pressed", "true");
  await expect(sustaining.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "false");
  const box = await toggle.boundingBox();
  expect(box && box.height).toBeGreaterThanOrEqual(44);
  const paid = page.locator(".nom-remind-row", { hasText: "Nomination" });
  await expect(paid.getByText("Paid")).toBeVisible();
  await expect(paid.getByRole("switch")).toHaveCount(0);
  await expect(page.getByText("AQRA Futurity")).toBeHidden();
  await page.getByText("Show past/ineligible").click();
  await expect(page.getByText("AQRA Futurity")).toBeVisible();
  await page.addStyleTag({ content: ".gx-tabbar { display: none !important; }" });
  await page.locator(".nom-remind-guide").screenshot({ path: "/opt/cursor/artifacts/reminders-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".nom-remind-guide").screenshot({ path: "/opt/cursor/artifacts/reminders-1280.png" });
});
