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
    if (path === "/api/community/me") return json({ person: { id: "person-1" } });
    if (path === "/api/community/people/person-1/horses") return json({ horses: [{ id: "horse-1", name: "Ace", breed: "quarter_horse" }] });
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

const HORSE = "02cb2eb3-4d08-4667-829e-3e1d594ca5c7";
const PROGRAM = "https://www.azqra.com/pdf/2026-27/2026-27%20TUP%20QH%20time%20of%20entry%20Stake%20Schedule.pdf";

test("a selected horse on the Turf Paradise AZQRA program sees race facts and that horse", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true, nominationManualPayments: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/filters") return json({ states: [{ state: "AZ", count: 2 }], tracks: [], unmapped: [] });
    if (path === "/api/nominations/races") {
      return json({
        races: [
          {
            id: "brasher",
            name: "Wayne Brasher Memorial",
            year: 2026,
            state: "AZ",
            distance: "300 yards",
            raceDateStart: "2026-11-28",
            purseAddedCents: 2500000,
            eligibilityBreed: "quarter_horse",
            age: { min: 3, max: null },
            eligibilitySummary: "3 & up",
            eligibilityNote: "Time of entry. $700 ($500 purse, $200 hair testing).",
            programUrl: PROGRAM,
            track: { id: "tup", name: "Turf Paradise AZQRA", slug: "turf-paradise-azqra", state: "AZ" },
            horse: { name: "Test Horse", eligibility: "Eligible", payment: "Paid: Nomination. Next: Sustaining due Jan 15, 2027" },
            nextDeadline: { id: "d-sus", kind: "sustaining", label: "Sustaining", dueOn: "2027-01-15", amountCents: 25000 },
            deadlines: [
              { id: "d-nom", kind: "original_nomination", label: "Nomination", dueOn: "2026-10-01", amountCents: 20000 },
              { id: "d-sus", kind: "sustaining", label: "Sustaining", dueOn: "2027-01-15", amountCents: 25000 },
            ],
          },
          {
            id: "aqra-futurity",
            name: "AQRA Futurity",
            year: 2027,
            state: "AZ",
            programUrl: PROGRAM,
            track: { id: "tup", name: "Turf Paradise AZQRA", slug: "turf-paradise-azqra", state: "AZ" },
            horse: { name: "Test Horse", eligibility: "Check eligibility", payment: "Nothing paid yet" },
            purseEstimate: { estimated: true, amount_cents: 45000000, basis_years: [2024, 2025, 2026] },
            deadlines: [],
          },
        ],
        total: 2,
      });
    }
    if (path === "/api/nominations/my-schedule") return json({ schedule: [] });
    if (path === "/api/nominations/upcoming-payments") return json({ payments: [], totalCents: 0, hiddenAmounts: 0 });
    if (path === "/api/nominations/track-meets") return json({ tracks: [] });
    return json({});
  });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(`/nominations?tab=shop&horse=${HORSE}&breed=quarter_horse&track=turf-paradise-azqra`);
  const brasher = page.locator(".nom-shop-card", { hasText: "Wayne Brasher Memorial" });
  await expect(brasher.getByText("Nov 28, 2026")).toBeVisible();
  await expect(brasher.getByText("300 yards")).toBeVisible();
  await expect(brasher.getByText("Added money $25,000")).toBeVisible();
  await expect(brasher.getByText("Eligible")).toBeVisible();
  await expect(brasher.getByText("Paid: Nomination. Next: Sustaining due Jan 15, 2027")).toBeVisible();
  await expect(brasher.getByText("Grade")).toHaveCount(0);
  await brasher.getByRole("button", { name: "See payment schedule" }).click();
  await expect(brasher.getByRole("heading", { name: "Payment schedule" })).toBeVisible();
  await expect(brasher.getByRole("heading", { name: "Conditions" })).toBeVisible();
  await expect(brasher.getByText("Time of entry. $700 ($500 purse, $200 hair testing).")).toBeVisible();
  await expect(brasher.getByRole("link", { name: "View official program" })).toHaveAttribute("href", PROGRAM);
  await expect(brasher.getByRole("link", { name: "View official book" })).toHaveCount(0);
  await expect(brasher.getByRole("heading", { name: "Where to send payment" })).toHaveCount(0);
  const futurity = page.locator(".nom-shop-card", { hasText: "AQRA Futurity" });
  await expect(futurity.getByText("Race date TBA")).toBeVisible();
  await expect(futurity.getByText("Check eligibility")).toBeVisible();
  await expect(futurity.getByText("Nothing paid yet")).toBeVisible();
  const estimate = futurity.locator(".nom-purse-estimate");
  await expect(estimate).toBeVisible();
  await expect(estimate).toContainText("Est. purse ~$450,000");
  await expect(estimate.locator("small")).toHaveText("Based on 2024–2026");
  expect(await estimate.evaluate((node) => getComputedStyle(node).borderStyle)).toBe("dashed");
  await expect(futurity).not.toContainText("yards");
  await page.addStyleTag({ content: ".gx-tabbar { display: none !important; }" });
  await page.locator(".nom-stakes").screenshot({ path: "/opt/cursor/artifacts/shop-azqra-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".nom-stakes").screenshot({ path: "/opt/cursor/artifacts/shop-azqra-1280.png" });
});

test("the shop lists stakes when the owner has no horses", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/filters") return json({ states: [{ state: "NM", count: 1 }], tracks: [], unmapped: [] });
    if (path === "/api/nominations/races") {
      return json({
        races: [
          {
            id: "ruidoso-futurity",
            name: "2027 Ruidoso QH Futurity",
            year: 2027,
            state: "NM",
            distance: "440 yards",
            raceDateStart: null,
            purseCents: 100000000,
            eligibility: { breed: "quarter_horse", sexes: [], ageMin: 2, ageMax: 2, summary: "2-year-olds" },
            track: { id: "ruidoso", name: "Ruidoso Downs", slug: "ruidoso-downs", state: "NM" },
            nextDeadline: { id: "d-nom", kind: "original_nomination", label: "Nomination", dueOn: "2027-03-01", amountCents: 50000 },
            deadlines: [{ id: "d-nom", kind: "original_nomination", label: "Nomination", dueOn: "2027-03-01", amountCents: 50000 }],
          },
        ],
        total: 1,
      });
    }
    if (path === "/api/nominations/my-schedule") return json({ schedule: [] });
    if (path === "/api/nominations/upcoming-payments") return json({ payments: [], totalCents: 0, hiddenAmounts: 0 });
    if (path === "/api/community/me") return json({ person: { id: "person-1" } });
    if (path === "/api/community/people/person-1/horses") return json({ horses: [] });
    return json({});
  });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/nominations?tab=shop&breed=quarter_horse&track=ruidoso-downs");
    await expect(page.getByRole("heading", { name: "2027 Ruidoso QH Futurity" })).toBeVisible();
    const overflow = await page.locator(".nom-stakes").evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  const card = page.locator(".nom-shop-card");
  await expect(card.getByText("Ruidoso Downs")).toBeVisible();
  await expect(card.getByText("Race date TBA")).toBeVisible();
  await expect(card.getByText("440 yards")).toBeVisible();
  await expect(card.getByText("2-year-old Quarter Horses")).toBeVisible();
  await expect(card.getByText(/Purse \$1,000,000/)).toBeVisible();
  await expect(card.getByText(/Due now: \$500 by/)).toBeVisible();
  await expect(card.getByText("Eligible")).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);
  await page.addStyleTag({ content: ".gx-tabbar { display: none !important; }" });
  await page.locator(".nom-stakes").screenshot({ path: "/opt/cursor/artifacts/shop-no-horses-390.png" });
  await page.getByRole("button", { name: "Nominate a horse" }).click();
  await expect(page.getByRole("dialog", { name: "Add your horse to nominate" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add horse" })).toHaveAttribute("href", "/account/horses?edit=new");
  await page.locator(".nom-add-horse").screenshot({ path: "/opt/cursor/artifacts/shop-add-horse-390.png" });
  await page.getByRole("button", { name: "Back to races" }).click();
  await expect(page.getByRole("heading", { name: "2027 Ruidoso QH Futurity" })).toBeVisible();
});
