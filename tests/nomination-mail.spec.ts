import { expect, test, type Page } from "@playwright/test";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RACE = "44444444-4444-4444-8444-444444444444";
const HORSE = "11111111-1111-4111-8111-111111111111";
const MAILING = "99999999-9999-4999-8999-999999999999";

/** A Utah calendar day, counted from today. The race page offers mailing only until the deadline. */
function day(days: number) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(read("year"), read("month") - 1, read("day") + days)).toISOString().slice(0, 10);
}

const DUE = day(20);

const quote = {
  available: true,
  nominationAmount: 250,
  mailingCost: 1.39,
  fee: 9,
  total: 260.39,
  payee: "Los Alamitos Quarter Horse Racing Association",
  mailTo: { name: "Los Alamitos Quarter Horse Racing Association", address: "4961 Katella Ave, Cypress, CA 90630" },
  estDelivery: "2026-12-22",
  mailing: null,
};

function race() {
  return {
    id: RACE,
    name: "Preview Cup",
    year: 2027,
    grade: "",
    trackName: "Example Downs",
    distance: "400 yards",
    eligibilityNote: "",
    formUrl: "",
    sourceLabel: "",
    sourceUrl: "",
    lastVerifiedOn: null,
    deadlines: [
      {
        id: "d1",
        label: "Nomination",
        dueOn: DUE,
        amountCents: 25000,
        payeeName: "Los Alamitos Quarter Horse Racing Association",
        paymentUrl: "https://example.com/pay",
        paymentUrlVerified: true,
        howToPay: "",
        sourceLabel: "",
        sourceUrl: "",
        lastVerifiedOn: null,
      },
    ],
  };
}

async function install(page: Page, options: { mail?: boolean | "off"; available?: boolean }) {
  const mail = options.mail !== false && options.mail !== "off";
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return json({
        user: {
          id: USER,
          username: "owner",
          displayName: "Example Owner",
          role: "member",
          emailVerified: true,
          profile: { firstName: "Example" },
          preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
        },
        passSeconds: 3600,
      });
    }
    if (path === "/api/features") {
      return json({ nominationsCalendar: true, nominationMail: options.mail === "off" ? false : mail });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/nominations/my-schedule") {
      return json({
        items: [
          {
            horseId: HORSE,
            horseName: "Fast Colt",
            raceId: RACE,
            raceName: "Preview Cup",
            deadlineId: "d1",
            label: "Nomination",
            dueOn: DUE,
            amountCents: 25000,
            paymentStatus: "unpaid",
          },
        ],
      });
    }
    if (path === `/api/nominations/races/${RACE}`) return json({ race: race() });
    if (path === "/api/nominations/mail/quote") {
      if (options.available === false) {
        return json({ available: false, reason: "This race has no mailing address on file.", nominationAmount: null, mailingCost: null, fee: 9, total: null, payee: null, mailTo: null, estDelivery: null });
      }
      return json(quote);
    }
    if (path === "/api/nominations/mail" && route.request().method() === "POST") {
      return json({ mailingId: MAILING, checkoutUrl: "https://checkout.test/pay" }, 201);
    }
    if (path === `/api/nominations/mail/${MAILING}`) {
      return json({
        status: "in_transit",
        tracking: "9400111899223344",
        timeline: [
          { label: "Paid", at: "2026-12-16T18:00:00.000Z" },
          { label: "Mailed", at: "2026-12-17T18:00:00.000Z" },
          { label: "In transit", at: "2026-12-18T18:00:00.000Z" },
        ],
      });
    }
    return json({});
  });
}

test("mail stays hidden unless nominationMail is true", async ({ page }) => {
  await install(page, { mail: "off" });
  await page.goto(`/nominations/races/${RACE}`);
  await expect(page.getByText("Preview Cup").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Mail it for me" })).toHaveCount(0);
  await page.goto(`/nominations/mail/${MAILING}`);
  await expect(page.getByRole("heading", { name: "Mail my nomination" })).toHaveCount(0);
});

test("a race with no mailing address explains why and does not offer mail", async ({ page }) => {
  await install(page, { available: false });
  await page.goto(`/nominations/races/${RACE}`);
  await expect(page.getByText("This race has no mailing address on file.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mail it for me" })).toHaveCount(0);
});

test("the owner reviews the mailing, then the $9 fee, and has to choose pay", async ({ page }) => {
  await install(page, {});
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/nominations/races/${RACE}`);
  await page.getByRole("button", { name: "Mail it for me" }).click();
  const dialog = page.getByRole("dialog", { name: "Mail it for me" });
  await expect(dialog.getByText("Fast Colt")).toBeVisible();
  await expect(dialog.getByText("4961 Katella Ave, Cypress, CA 90630")).toBeVisible();
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog.getByText("Mailing & postage")).toBeVisible();
  await expect(dialog.getByText("$1.39")).toBeVisible();
  await expect(dialog.getByText("Stayblz fee $9.00")).toBeVisible();
  await expect(dialog.getByRole("listitem").filter({ hasText: "Total" })).toContainText("$260.39");
  await expect(dialog.getByText("Once your check is mailed, this payment is final. No refunds or chargebacks.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Pay $260.39" })).toBeDisabled();
  await dialog.getByRole("button", { name: /Once your check is mailed/ }).click();
  await expect(dialog.getByRole("button", { name: "Pay $260.39" })).toBeEnabled();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("a replaced, unpaid mailing does not say it was paid or couldn't be mailed", async ({ page }) => {
  await install(page, {});
  await page.route(`**/api/nominations/mail/${MAILING}`, (route) => route.fulfill({ json: { status: "replaced", tracking: null, timeline: [] } }));
  await page.goto(`/nominations/mail/${MAILING}`);
  await expect(page.locator(".nom-mail-now")).toHaveText("Not paid. This payment page was closed.");
  await expect(page.locator(".nom-mail-timeline li")).toHaveCount(0);
  await expect(page.getByText("Couldn't be mailed")).toHaveCount(0);
});

test("after payment the mailing shows Paid, Mailed, and In transit", async ({ page }) => {
  await install(page, {});
  await page.goto(`/nominations/mail/${MAILING}`);
  await expect(page.getByRole("heading", { name: "Mail my nomination" })).toBeVisible();
  await expect(page.locator(".nom-mail-timeline")).toContainText("Paid");
  await expect(page.locator(".nom-mail-timeline")).toContainText("Mailed");
  await expect(page.locator(".nom-mail-timeline")).toContainText("In transit");
  await expect(page.locator(".nom-mail-chip")).toHaveText("Mailed");
  await expect(page.getByText("9400111899223344")).toBeVisible();
  await expect(page.getByText("Once your check is mailed, this payment is final. No refunds or chargebacks.")).toBeVisible();
});
