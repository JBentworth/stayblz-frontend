import { expect, test, type Page } from "@playwright/test";

const stableId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Owner User", role: "member", email: "owner@example.test" };
const processor = { provider: "stripe", live: true, label: "Stripe", publishableKey: "pk_live_" + "Ab12".repeat(6), payoutBankInStayblz: false };
const fees = {
  card: { bps: 299, fixed: 30, cap: 0 },
  bank: { bps: 100, fixed: 0, cap: 500 },
  keyed: { bps: 350, fixed: 30, cap: 0 },
  reader: { bps: 250, fixed: 5, cap: 0 },
};

const merchant = {
  status: "active",
  charges_enabled: true,
  legal_name: "Supreme Q Racing",
  business_type: "company",
  email: "office@supremeq.test",
  phone: "",
  statement_name: "SUPREME Q RACING",
  payout: {},
  invoice_prefix: "SQR",
  next_number: 3,
  terms_days: 15,
  default_memo: "",
  accept_card: true,
  accept_bank: true,
  test: false,
};

async function openSettings(
  page: Page,
  opts: { merchant?: boolean; payPreviewMessage?: string | null; role?: string; patch?: { status: number; body: unknown } } = {},
) {
  const patches: unknown[] = [];
  const puts: unknown[] = [];
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Supreme Q Racing", role: opts.role ?? "owner" }] });
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: opts.role ?? "owner",
        stableName: "Supreme Q Racing",
        settings: { mode: "live", fees, payoutDelayDays: 2 },
        merchant: opts.merchant === false ? null : { status: "active", charges_enabled: true },
        balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 0,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/setup" && req.method() === "GET") {
      return json({
        merchant: opts.merchant === false ? null : merchant,
        suggested: { legalName: "Supreme Q Racing", statementName: "SUPREME Q RACING", invoicePrefix: "SQR" },
        processor,
        ...(opts.payPreviewMessage === null || opts.payPreviewMessage === undefined ? {} : { payPreviewMessage: opts.payPreviewMessage }),
      });
    }
    if (path === "/api/workspace/billing/setup" && req.method() === "PATCH") {
      patches.push(req.postDataJSON());
      if (opts.patch) return json(opts.patch.body, opts.patch.status);
      const body = req.postDataJSON() as { payPreviewMessage?: string };
      return json({ ok: true, payPreviewMessage: body.payPreviewMessage ?? "" });
    }
    if (path === "/api/workspace/billing/setup" && req.method() === "PUT") {
      puts.push(req.postDataJSON());
      return json({ ok: true });
    }
    return route.fulfill({ status: 403, json: { error: "Private" } });
  });
  await page.goto("/workspace/billing/settings");
  await expect(page.getByRole("heading", { name: opts.merchant === false ? "Set up payments" : "Payments settings" })).toBeVisible();
  return { patches, puts };
}

test("the shared-invoice message setting saves with PATCH and stays off the PUT payload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { patches, puts } = await openSettings(page, { payPreviewMessage: "Thank you for your business." });
  const field = page.getByLabel("Message on shared invoice links");
  await expect(field).toBeVisible();
  await expect(page.getByText("28/80")).toBeVisible();
  await field.fill("Thank you for boarding with us.");
  await expect(page.getByText("31/80")).toBeVisible();
  await page.getByRole("button", { name: "Save message" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  expect(patches).toEqual([{ payPreviewMessage: "Thank you for boarding with us." }]);
  await page.getByRole("button", { name: "Save settings" }).click();
  expect(puts).toHaveLength(1);
  expect(puts[0]).not.toHaveProperty("payPreviewMessage");
});

test("an empty shared-invoice message hides the line", async ({ page }) => {
  const { patches } = await openSettings(page, { payPreviewMessage: "Thank you for your business." });
  await page.getByLabel("Message on shared invoice links").fill("");
  await page.getByRole("button", { name: "Save message" }).click();
  await expect(page.getByText("Saved. Shared invoice links will hide the message.")).toBeVisible();
  expect(patches).toEqual([{ payPreviewMessage: "" }]);
});

test("the shared-invoice message stays hidden without a merchant or on an older backend", async ({ page }) => {
  await openSettings(page, { merchant: false, payPreviewMessage: "Thank you for your business." });
  await expect(page.getByLabel("Message on shared invoice links")).toHaveCount(0);
  await openSettings(page, { merchant: true });
  await expect(page.getByLabel("Message on shared invoice links")).toHaveCount(0);
});

test("a pending preview-message migration shows a friendly not-available message", async ({ page }) => {
  await openSettings(page, {
    payPreviewMessage: "Thank you for your business.",
    patch: { status: 503, body: { error: "Invoice preview messages are not available until the preview message migration is applied.", code: "schema_pending" } },
  });
  await page.getByRole("button", { name: "Save message" }).click();
  await expect(page.getByRole("alert")).toHaveText("Invoice preview messages are not available yet.");
});
