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
  await page.goto(`/nominations/pay/${DEADLINE}`);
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
    if (path === `/api/nominations/pay/${DEADLINE}`) {
      return json({
        deadline: { id: DEADLINE, label: "Sustaining payment", dueOn: "2026-12-17", amountCents: 25000 },
        race: { id: "race-preview", name: "Preview Cup" },
        payee: { name: "Example Association", payableTo: "Preview Cup Sustaining", address: ["100 Example Ave"] },
        horses: [{ id: "horse-colt", name: "Preview Yearling" }],
        prefill: true,
        certifiedMail: true,
        form: {
          title: "Preview Cup nomination form",
          sourceUrl: "https://example.com/forms/preview-cup",
          pageCount: 1,
          fields: [{ id: "horse", key: "horseName", label: "Horse", value: "Preview Yearling", page: 1, x: 0.1, y: 0.2, w: 0.4, h: 0.04 }],
        },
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
