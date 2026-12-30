import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: horseId,
  horseName: "Silver Mare",
  ownership: "client",
  clientName: "Colton Vantassel",
  billingClientId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "in_heat",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};
const shareOwner = {
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  name: "Colton Vantassel",
  email: "colton@example.test",
  phone: "8018899586",
  company: "",
  notes: "",
  archived: false,
};
const otherOwner = {
  id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  name: "Riley Client",
  email: "riley@example.test",
  phone: "",
  company: "",
  notes: "",
  archived: false,
};

async function mockShareBarn(
  page: Page,
  options: {
    clients?: Record<string, unknown>[];
    mare?: Record<string, unknown>;
    smsSent?: boolean;
    posted?: Record<string, unknown>[];
  } = {},
) {
  const clients = options.clients ?? [shareOwner, otherOwner];
  const currentMare = options.mare ?? mare;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ reproduction: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({ items: [{ id: horseId, horseName: "Silver Mare", sex: "Mare", ownership: "client", clientName: currentMare.clientName, billingClientId: currentMare.billingClientId ?? null }] });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [currentMare] });
    if (path === `/api/workspace/reproduction/mares/${horseId}`) {
      return json({ mare: currentMare, cycles: [], checks: [], pregnancy: null });
    }
    if (path === "/api/workspace/billing/clients" || path === "/api/workspace/reproduction/billing/clients") {
      return json({ clients });
    }
    if (path === "/api/workspace/reproduction/shares") {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        options.posted?.push(body);
        const smsSent = options.smsSent ?? body.sendSms === true;
        return json({
          sharePath: "/repro/share/share-token-abcdefghijklmnopqrstuv",
          emailSent: body.sendEmail === true,
          smsSent,
          share: {
            id: "share-1",
            memberHorseId: horseId,
            billingClientId: body.billingClientId ?? null,
            reportType: body.reportType ?? "update",
            title: "Silver Mare update",
            customNote: body.customNote ?? "",
            includedCheckIds: [],
            includedMediaIds: [],
            pregnancyId: null,
            foalingRecordId: null,
            recipientName: body.recipientName ?? "",
            recipientEmail: body.recipientEmail ?? "",
            recipientPhone: body.recipientPhone ?? "",
            sentVia: body.sendSms ? "sms" : body.sendEmail ? "email" : "link",
            sentAt: "2026-12-29T22:00:00.000Z",
            expiresAt: null,
            revokedAt: null,
            viewCount: 0,
            active: true,
            sharePath: "/repro/share/share-token-abcdefghijklmnopqrstuv",
            createdAt: "2026-12-29T22:00:00.000Z",
          },
        }, 201);
      }
      return json({ shares: [] });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });
}

async function openShare(page: Page) {
  await page.goto(`/workspace/reproduction/mares/${horseId}`);
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: "Share Client Update" }).click();
  const sheet = page.getByRole("dialog", { name: "Share update with client" });
  await expect(sheet).toBeVisible();
  return sheet;
}

test("mare share preselects the owner and sends one mocked text", async ({ page }) => {
  test.setTimeout(60_000);
  const posted: Record<string, unknown>[] = [];
  await mockShareBarn(page, { posted });
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = await openShare(page);
  await expect(sheet.getByLabel("Owner")).toHaveValue(shareOwner.id);
  await expect(sheet.getByText("Phone (801) 889-9586")).toBeVisible();
  await expect(sheet.getByText("Email colton@example.test")).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "Past shares" })).toHaveCount(0);
  await expect(sheet.getByText("Mare checks to include")).toHaveCount(0);
  await expect(sheet.getByLabel("Report type")).toBeHidden();
  await expect(sheet.getByRole("button", { name: "Text", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: "Send text" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Send text" }).click({ force: true });
  expect(posted).toHaveLength(0);
  await sheet.getByLabel("Update").fill("Updating Records from Kayson Turner to Colton V");
  await sheet.getByText("More options").click();
  await expect(sheet.getByLabel("Report type")).toBeVisible();
  await sheet.getByLabel("Owner").selectOption(otherOwner.id);
  await expect(sheet.getByText("No phone on file")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Email", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: "Send email" })).toBeEnabled();
  await sheet.getByLabel("Owner").selectOption(shareOwner.id);
  await sheet.getByRole("button", { name: "Link only" }).click();
  await expect(sheet.getByRole("button", { name: "Create link" })).toBeEnabled();
  await sheet.getByRole("button", { name: "Text", exact: true }).click();
  await sheet.getByRole("button", { name: "Send text" }).click();
  await expect(sheet.getByRole("status")).toHaveText("Text sent to Colton Vantassel at (801) 889-9586.");
  await expect(sheet.getByRole("button", { name: "Sent" })).toBeDisabled();
  await expect(sheet.getByRole("button", { name: "Copy link" })).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "Past shares" })).toBeVisible();
  await sheet.getByRole("button", { name: "Sent" }).click({ force: true });
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({
    memberHorseId: horseId,
    billingClientId: shareOwner.id,
    recipientPhone: "8018899586",
    sendSms: true,
    sendEmail: false,
    customNote: "Updating Records from Kayson Turner to Colton V",
  });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("link only creates a share without texting or emailing", async ({ page }) => {
  test.setTimeout(60_000);
  const posted: Record<string, unknown>[] = [];
  await mockShareBarn(page, { posted });
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = await openShare(page);
  await sheet.getByLabel("Update").fill("Please open the mare report.");
  await sheet.getByRole("button", { name: "Link only" }).click();
  await sheet.getByRole("button", { name: "Create link" }).click();
  await expect(sheet.getByRole("status")).toHaveText("Update saved. Copy the client link to share it.");
  await expect(sheet.getByRole("button", { name: "Link created" })).toBeDisabled();
  await expect(sheet.getByRole("button", { name: "Sent" })).toHaveCount(0);
  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ sendSms: false, sendEmail: false });
});

test("a failed text does not label the button Sent", async ({ page }) => {
  test.setTimeout(60_000);
  const posted: Record<string, unknown>[] = [];
  await mockShareBarn(page, { posted, smsSent: false });
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = await openShare(page);
  await sheet.getByLabel("Update").fill("Checking in.");
  await sheet.getByRole("button", { name: "Send text" }).click();
  await expect(sheet.getByRole("status")).toHaveText("The update is ready, but the text to Colton Vantassel was not sent.");
  await expect(sheet.getByRole("button", { name: "Link created" })).toBeDisabled();
  await expect(sheet.getByRole("button", { name: "Sent" })).toHaveCount(0);
  expect(posted).toHaveLength(1);
});

test("duplicate client names are not preselected", async ({ page }) => {
  test.setTimeout(60_000);
  await mockShareBarn(page, {
    mare: { ...mare, billingClientId: null, clientName: "Riley Client" },
    clients: [
      { ...otherOwner, id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", email: "one@example.test" },
      { ...otherOwner, id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", email: "two@example.test", phone: "8015550100" },
    ],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = await openShare(page);
  await expect(sheet.getByLabel("Owner")).toHaveValue("");
});

test("no contact on file labels the action Create link", async ({ page }) => {
  test.setTimeout(60_000);
  await mockShareBarn(page, {
    mare: { ...mare, billingClientId: null, clientName: "" },
    clients: [],
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  const sheet = await openShare(page);
  await expect(sheet.getByRole("button", { name: "Create link" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Link only" })).toHaveAttribute("aria-pressed", "true");
});
