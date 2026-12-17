import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HORSE = "11111111-1111-4111-8111-111111111111";
const RACE = "44444444-4444-4444-8444-444444444444";
const DUE = "88888888-8888-4888-8888-888888888888";
const PAID = "99999999-9999-4999-8999-999999999999";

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

const timeline = {
  next: {
    horseId: HORSE,
    horseName: "Fast Colt",
    raceId: RACE,
    raceName: "Two Year Old",
    trackName: "Los Alamitos",
    deadlineId: DUE,
    installmentKey: "sustaining:2",
    label: "Sustaining payment",
    kind: "sustaining",
    dueOn: "2026-12-29",
    amountCents: 25000,
    status: "due",
    paymentId: null,
    daysLeft: 12,
  },
  stakes: [{
    raceId: RACE,
    raceName: "Two Year Old",
    trackName: "Los Alamitos",
    installments: [
      {
        id: PAID,
        key: "original_nomination:1",
        kind: "original_nomination",
        label: "Nomination",
        dueOn: "2026-11-01",
        amountCents: 50000,
        status: "paid_manual",
        paymentId: "pay-1",
        record: { id: "pay-1", amountCents: 50000, paidOn: "2026-10-28", method: "check", reference: "1042", note: "", receiptUrl: "" },
      },
      {
        id: DUE,
        key: "sustaining:2",
        kind: "sustaining",
        label: "Sustaining payment",
        dueOn: "2026-12-29",
        amountCents: 25000,
        status: "due",
        paymentId: null,
        record: null,
      },
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        key: "entry_fee:3",
        kind: "entry_fee",
        label: "Entry fee",
        dueOn: "2027-02-01",
        amountCents: null,
        status: "due",
        paymentId: null,
        record: null,
      },
    ],
  }],
};

const horse = {
  id: HORSE,
  name: "Fast Colt",
  breed: "Quarter Horse",
  sex: "colt",
  foaledYear: 2024,
  color: "",
  sire: "",
  dam: "",
  trainer: "",
  location: "",
  coverImageId: null,
  images: [],
  records: [],
  owners: [],
  mine: true,
  owner: { id: USER, name: "Example Owner", me: true, isFollowing: false },
  stats: { earningsCents: null },
};

function shot(page: import("@playwright/test").Page, name: string) {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  return page.screenshot({ path: `/opt/cursor/artifacts/${name}.png`, fullPage: true });
}

test("the horse timeline, next payment, and mark-as-paid sheet", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") {
      return json({ nominationsCalendar: true, nominationPay: true, nominationMail: true, nominationManualPayments: true });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === `/api/community/horses/${HORSE}`) return json({ horse });
    if (path === `/api/community/horses/${HORSE}/posts`) return json({ posts: [], next: null });
    if (path === `/api/nominations/horses/${HORSE}/nominations`) return json({ canEdit: true, nominations: [] });
    if (path === `/api/nominations/horses/${HORSE}/schedule`) return json({ schedule: [] });
    if (path === `/api/nominations/horses/${HORSE}/suggestions`) return json({ suggestions: [] });
    if (path === `/api/nominations/horses/${HORSE}/payment-timeline`) return json(timeline);
    if (path === "/api/nominations/upcoming-payments") {
      return json({ payments: [timeline.next], totalCents: 25000, hiddenAmounts: 1, windowDays: 30 });
    }
    if (path === `/api/nominations/horses/${HORSE}/manual-payments` && route.request().method() === "POST") {
      return json({ payment: { id: "pay-2" } }, 201);
    }
    return json({});
  });

  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await page.locator("#nominations").scrollIntoViewIfNeeded();
  await expect(page.getByText("Next payment")).toBeVisible();
  await expect(page.getByText("Paid by you")).toBeVisible();
  await expect(page.getByText("Sustaining payment").first()).toBeVisible();
  await expect(page.getByText("$500.00")).toBeVisible();
  await expect(page.locator(".nom-installment", { hasText: "Entry fee" })).not.toContainText("$");
  await page.locator("#nominations").screenshot({ path: "/opt/cursor/artifacts/horse-timeline-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("#nominations").scrollIntoViewIfNeeded();
  await page.locator("#nominations").screenshot({ path: "/opt/cursor/artifacts/horse-timeline-1280.png" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Mark as paid" }).first().click();
  await expect(page.getByRole("dialog", { name: "Mark as paid" })).toBeVisible();
  await expect(page.getByLabel("Amount paid")).toHaveValue("250.00");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.locator(".nom-pay-sheet").screenshot({ path: "/opt/cursor/artifacts/mark-paid-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".nom-pay-sheet").screenshot({ path: "/opt/cursor/artifacts/mark-paid-1280.png" });
  await page.getByRole("button", { name: "Close" }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations?tab=mine");
  await expect(page.getByRole("heading", { name: "Due in the next 30 days" })).toBeVisible();
  await expect(page.locator(".nom-upcoming").getByText("$250.00").first()).toBeVisible();
  await expect(page.getByText("Fast Colt")).toBeVisible();
  await shot(page, "upcoming-payments-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "upcoming-payments-1280");
});
