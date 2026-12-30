import { expect, test, type Page } from "@playwright/test";

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CLIENT = "c1111111-1111-4111-8111-111111111111";

async function mock(page: Page, { from = null as string | null, smsStatus = 409 as number } = {}) {
  const created: string[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session") return json({ user: { id: "m", username: "m", displayName: "Owner", role: "member", email: "m@example.test" }, passSeconds: 3600 });
    if (path === "/api/features") return json({ sms: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspace/billing/overview") return json({ role: "owner", stableName: "Supreme Q Racing", merchant: { status: "active", charges_enabled: true, accept_card: true, accept_bank: true }, settings: {} });
    if (path === "/api/workspace/billing/clients") return json({ clients: [{ id: CLIENT, name: "Savannah Canales", email: "savannah@example.test", phone: "5055550100" }] });
    if (path === "/api/workspace/billing/horses") return json({ horses: [] });
    if (path === "/api/workspace/billing/sms/registration") return json({ registration: { status: "draft", displayName: "Supreme Q Racing", legalName: "Supreme Q Racing" } });
    if (path === "/api/workspace/billing/setup") return json({ merchant: null, suggested: { legalName: "Supreme Q Racing", statementName: "SQR", invoicePrefix: "SQR" } });
    if (path === "/api/workspace/billing/sms/usage" || path === "/api/workspace/billing/sms/number") return json({ sms: true, from, priceCentsPerSegment: 5, campaignApproved: false, campaignStatus: "not_configured", sendingReady: false, month: { messages: 0, segments: 0, billedCents: 0 } });
    if (path === "/api/workspace/billing/feature-consents" && req.method() === "GET") {
      return json({
        hasPaymentMethod: true,
        features: [{ featureKey: "sms", title: "Stayblz Texting", description: "Text from the barn.", priceSummary: "Stayblz Texting — $29.00 setup, $9.00 per month per barn, $0.05 per text segment", priceCents: 5, billingUnit: "per_segment", termsVersion: "2026-12-29", approved: true, acceptedAt: "2026-12-26T12:00:00Z", acceptedByUserId: "m" }],
      });
    }
    if (path === "/api/workspace/billing/sms/number/provision" && req.method() === "POST") return json({ from: "+16072289032", reused: true, purchased: false, campaignStatus: "assigned" }, 201);
    if (path === "/api/workspace/billing/invoices" && req.method() === "POST") {
      created.push("create");
      return json({ invoice: { id: "inv-1", status: "draft" } }, 201);
    }
    if (path.endsWith("/sms") && req.method() === "POST") return json({ error: "No dedicated texting number is assigned to this barn yet.", code: "SMS_NUMBER_REQUIRED" }, smsStatus);
    return json({});
  });
  return created;
}

test("Send invoice by text opens setup and does not ask for a card when the barn has no number", async ({ page }) => {
  const created = await mock(page, { from: null });
  await page.goto("/workspace/billing/invoices/new");
  await page.getByRole("combobox", { name: "Bill to" }).click();
  await page.getByRole("option", { name: "Savannah Canales" }).click();
  await page.getByLabel("Description").fill("Half a hay bill");
  await page.getByLabel("Price ($)").fill("40.00");
  await page.getByRole("button", { name: "Send invoice by text" }).click();
  await page.getByRole("button", { name: "Send invoice by text" }).last().click();
  await expect(page.getByRole("heading", { name: "Barn texting" })).toBeVisible();
  await expect(page.getByText("Add a card or bank account on file before sending a text.")).toHaveCount(0);
  expect(created).toEqual([]);
  await page.getByRole("link", { name: "Back to the invoice" }).click();
  await expect(page.getByLabel("Description")).toHaveValue("Half a hay bill");
});

test("a barn owner sees the Stayblz texting price and registration form", async ({ page }) => {
  await mock(page, { from: null });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/billing/texting");
  await expect(page.locator(".txt-price")).toHaveText("Stayblz Texting — $29.00 setup, $9.00 per month per barn, $0.05 per text segment");
  await expect(page.locator(".txt-price")).toHaveCount(1);
  await expect(page.getByLabel("Legal business name")).toHaveValue("Supreme Q Racing");
  await expect(page.getByLabel("Mobile phone")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Choose a state" })).toBeVisible();
  await expect(page.getByText("Save the barn details")).toHaveCount(0);
  await expect(page.getByText("account-alert")).toHaveCount(0);
  await expect(page.getByText("carrier review")).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/barn-texting-setup.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/barn-texting-setup-390.png", fullPage: true });
  const submit = page.getByRole("button", { name: "Submit registration" });
  await expect(submit).toBeDisabled();
});

test("admin texting page assigns an owned number", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session") return json({ user: { id: "a", username: "a", displayName: "Admin", role: "admin", email: "a@example.test" }, passSeconds: 3600 });
    if (path === "/api/features") return json({ sms: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/admin/sms/numbers") return json({ numbers: [{ from: "+16072289032", stableId: null, assigned: false, reserved: true }, { from: "+15055550888", stableId: null, assigned: false }] });
    if (path === "/api/admin/stables") return json({ stables: [{ id: STABLE, name: "Supreme Q Racing" }] });
    if (path === `/api/admin/sms/stables/${STABLE}` && route.request().method() === "PUT") return json({ from: "+15055550888" });
    return json({});
  });
  await page.goto("/admin/sms");
  await page.getByRole("button", { name: "Choose a barn" }).click();
  await page.getByRole("option", { name: "Supreme Q Racing" }).click();
  await page.getByRole("button", { name: "Choose an unassigned number" }).click();
  await page.getByRole("option", { name: "+15055550888" }).click();
  await page.getByRole("button", { name: "Assign number" }).click();
  await expect(page.getByText("Assigned +15055550888.")).toBeVisible();
});

test("the public barn opt-in page records consent without login", async ({ page }) => {
  const posts: unknown[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === `/api/public/barn-texting/barn/${STABLE}` && req.method() === "GET") {
      return json({
        barn: "Supreme Q Racing",
        consentText: "I agree to receive invoice and account texts from Supreme Q Racing through Stayblz. Message frequency varies. Message and data rates may apply. Reply STOP to opt out. Reply HELP for help. See the Stayblz Privacy Policy and Terms.",
        privacyPath: "/privacy",
        termsPath: "/terms",
      });
    }
    if (path === `/api/public/barn-texting/barn/${STABLE}` && req.method() === "POST") {
      posts.push(req.postDataJSON());
      return json({ phone: "+15055550100", accepted: true }, 201);
    }
    if (path === "/api/auth/me" || path === "/api/auth/session") return json({ error: "Sign in" }, 401);
    return json({});
  });
  await page.goto(`/barn-texting/barn/${STABLE}`);
  await expect(page.getByRole("heading", { name: "Barn invoice texts" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Terms" })).toBeVisible();
  await page.getByLabel("Mobile number").fill("5055550100");
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Agree to barn texts" }).click();
  await expect(page.getByText("You agreed to texts from Supreme Q Racing.")).toBeVisible();
  expect(posts).toEqual([{ phone: "5055550100", consentAccepted: true }]);
});
