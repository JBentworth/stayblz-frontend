import { expect, test } from "@playwright/test";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEADLINE = "d-pay";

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

test("the pay kit stays hidden until FEATURE_NOMINATION_PAY is on", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { nominationsCalendar: true, nominationPay: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path.startsWith("/api/messages")) return route.fulfill({ json: { personal: 0, alerts: [], alertsUnread: 0 } });
    return route.fulfill({ json: {} });
  });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
});

test("a returning member with one horse reaches the kit in three taps", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true, nominationChecks: false });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/my-schedule") {
      return json({
        schedule: [{
          horseId: "horse-colt",
          horseName: "Preview Yearling",
          raceId: "race-preview",
          raceName: "Preview Cup",
          deadlineId: DEADLINE,
          label: "Sustaining payment",
          dueOn: "2026-12-17",
          amountCents: 25000,
          paymentStatus: "unpaid",
          payeeName: "Example Association",
          paymentUrl: "https://example.com/pay",
        }],
      });
    }
    if (path === "/api/nominations/races/race-preview/documents") {
      return json({ documents: [{ id: "doc-preview", title: "Preview Cup nomination form", kind: "nomination_form" }] });
    }
    if (path === "/api/nominations/races/race-preview/kit") {
      if (route.request().method() === "POST") {
        return json({
          filledForm: { id: "filled-preview", strategy: "overlay", signedAt: "2026-12-16T00:00:00.000Z" },
          cover: {
            payableTo: "Preview Cup Sustaining",
            addressLines: ["100 Example Ave", "Cypress, CA 90630"],
            payeeVerified: true,
            deadlineLabel: "Sustaining payment",
            dueOn: "2026-12-17",
            amountCents: 25000,
            certifiedMail: true,
            email: null,
            fax: null,
          },
          pdfBase64: "aGVsbG8=",
        });
      }
      return json({
        facts: { horseName: "Preview Yearling", ownerName: "Example Owner" },
        strategy: "overlay",
        cover: {
          payableTo: "Preview Cup Sustaining",
          addressLines: ["100 Example Ave", "Cypress, CA 90630"],
          payeeVerified: true,
          deadlineLabel: "Sustaining payment",
          dueOn: "2026-12-17",
          amountCents: 25000,
          certifiedMail: true,
          email: null,
          fax: null,
        },
        blocked: ["cardNumber", "ssn", "taxId", "signature"],
        document: { id: "doc-preview", title: "Preview Cup nomination form" },
      });
    }
    if (path.includes("/payments/")) return json({ ok: true });
    return json({});
  });
  await page.goto("/nominations");
  await page.getByRole("link", { name: "Pay", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Which horse?" })).toHaveCount(0);
  await page.getByRole("button", { name: "Looks right" }).click();
  await expect(page.getByRole("heading", { name: "Sign" })).toBeVisible();
  const pad = page.getByLabel("Draw your signature");
  const box = await pad.boundingBox();
  if (!box) throw new Error("missing pad");
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 80);
  await page.mouse.up();
  await page.getByRole("button", { name: "Use this signature" }).click();
  await expect(page.getByRole("heading", { name: "Get my kit" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
  await expect(page.getByText("Send this by certified mail.")).toBeVisible();
  await expect(page.getByText("Pay digitally")).toHaveCount(0);
});

test("a real not-found stays an error instead of the example kit", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/races/missing/documents") return json({ documents: [{ id: "doc-missing", kind: "nomination_form", title: "Form" }] });
    if (path === "/api/nominations/races/missing/kit") return json({ error: "That race was not found.", code: "not_found" }, 404);
    return json({});
  });
  await page.goto("/nominations/races/missing/pay?deadlineId=d-pay&horseId=horse-colt");
  await expect(page.getByRole("alert")).toContainText("That race was not found.");
  await expect(page.getByText("Preview Yearling")).toHaveCount(0);
});
