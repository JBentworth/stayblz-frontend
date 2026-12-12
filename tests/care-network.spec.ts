import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/opt/cursor/artifacts";

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Avant Glory",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2019,
  color: "Bay",
  sire: "Khozan",
  dam: "Shes Got the Look",
  status: "racing",
  trainer: "",
  location: "",
  description: "",
  owned: false,
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  stats: { starts: 30, wins: 7, places: 8, shows: 2, earningsCents: 27060500, lastRace: null },
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  images: [],
  records: [],
  owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
};

async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "admin", email: "jason@example.com" };
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path === `/api/horse-papers/${HORSE}`) return route.fulfill({ json: { papers: [{ id: "33333333-3333-4333-8333-333333333333", kind: "registration", label: "Registration", number: "QH1", issuedOn: null, expiresOn: null, notes: "", file: null, addedBy: null, canRemove: true, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" }], role: "lead" } });
    if (path === `/api/my-horses/${HORSE}/claim` && method === "POST")
      return route.fulfill({ status: 201, json: { claim: { id: "44444444-4444-4444-8444-444444444444", horseId: HORSE, status: "claimed_pending", evidence: "transfer", breed: "thoroughbred", registry: "The Jockey Club", registrationNumber: "ABC", hasFile: false, createdAt: "2026-12-12T00:00:00.000Z" } } });
    if (path === `/api/my-horses/${HORSE}/send` && method === "POST")
      return route.fulfill({
        status: 201,
        json: {
          provider: { id: "55555555-5555-4555-8555-555555555555", providerType: "vet", access: "edit_records", defaultPayer: "owner", status: "pending", canBill: false, billingEnabled: false, createdAt: "2026-12-12T00:00:00.000Z" },
          link: "https://stayblz-app.com/care/invite/ab".padEnd(64 + "https://stayblz-app.com/care/invite/".length, "c") + "?ref=" + ME + "&utm_source=care&utm_medium=invite&utm_campaign=horse",
          suggestedText: "Jason sent you Avant Glory on Stayblz.",
        },
      });
    if (path === `/api/my-horses/${HORSE}/providers`)
      return route.fulfill({ json: { providers: [{ id: "55555555-5555-4555-8555-555555555555", providerType: "vet", accountId: "66666666-6666-4666-8666-666666666666", access: "edit_records", defaultPayer: "owner", status: "active", canBill: false, billingEnabled: false, createdAt: "2026-12-12T00:00:00.000Z", acceptedAt: "2026-12-12T00:00:00.000Z", endedAt: null }] } });
    if (path === `/api/my-horses/${HORSE}/activity`)
      return route.fulfill({ json: { activity: [{ id: "77777777-7777-4777-8777-777777777777", actorId: ME, action: "sent", summary: "Sent to a vet", createdAt: "2026-12-12T18:00:00.000Z" }] } });
    if (path === `/api/horses/${HORSE}/records` && method === "GET")
      return route.fulfill({ json: { records: [{ id: "88888888-8888-4888-8888-888888888888", horseId: HORSE, providerId: null, authorId: ME, kind: "exam", recordOn: "2026-12-12", notes: "Sound.", expiresOn: null, shoeType: null, front: null, hind: null, nextDue: null, createdAt: "2026-12-12T18:00:00.000Z" }] } });
    if (path === "/api/admin/care/claims")
      return route.fulfill({
        json: {
          claims: [
            { id: "99999999-9999-4999-8999-999999999991", horseId: HORSE, claimantId: ME, status: "held", evidence: "registration", breed: "quarter_horse", registry: "AQHA", registrationNumber: "QH1", matchKey: "reg:QH1", hasFile: true, transferFrom: null, createdAt: "2026-12-12T00:00:00.000Z" },
            { id: "99999999-9999-4999-8999-999999999992", horseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", claimantId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", status: "held", evidence: "bill_of_sale", breed: "quarter_horse", registry: "AQHA", registrationNumber: "QH1", matchKey: "reg:QH1", hasFile: true, transferFrom: null, createdAt: "2026-12-12T01:00:00.000Z" },
          ],
        },
      });
    if (path === "/api/admin/stables") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/admin/accounts") return route.fulfill({ json: { accounts: [] } });
    if (path === "/api/admin/events") return route.fulfill({ json: { events: [] } });
    if (path === "/api/community/people") return route.fulfill({ json: { people: [], page: 1, hasNext: false } });
    return route.fulfill({ json: {} });
  });
}

async function shot(page: Page, name: string) {
  if (!existsSync(ART)) return;
  mkdirSync(ART, { recursive: true });
  const target = page.locator(".care-page, .care-card").first();
  await target.scrollIntoViewIfNeeded();
  await target.screenshot({ path: `${ART}/${name}.png` });
}

test("care network claim, send, records, access, and the admin queue", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await signedIn(page);
  await page.goto(`/account/horses/${HORSE}/care?panel=claim`);
  await expect(page.getByRole("heading", { name: "Claim ownership" })).toBeVisible();
  await expect(page.getByText("Unverified")).toBeVisible();
  await expect(page.getByText("Not shown as owned until a claim is verified.")).toBeVisible();
  await page.getByLabel("Ask the previous owner to confirm").check();
  await page.getByRole("textbox", { name: "Registry" }).fill("The Jockey Club");
  await page.getByRole("textbox", { name: "Registration number" }).fill("ABC");
  await page.getByRole("button", { name: "Submit claim" }).click();
  await expect(page.getByText("Claimed (pending)")).toBeVisible();
  await expect(page.getByText(/\$|Pay|price/i)).toHaveCount(0);
  await shot(page, "care-claim");

  await page.getByRole("button", { name: "Send" }).click();
  await page.getByLabel("Vet").check();
  await page.getByLabel("Or phone").fill("4055550100");
  await page.locator("form").getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Share this link yourself")).toBeVisible();
  await expect(page.getByRole("link", { name: "Text it from my phone" })).toHaveAttribute("href", /sms:\?&body=/);
  await expect(page.getByRole("button", { name: "Copy" })).toBeVisible();
  await shot(page, "care-send");

  await page.getByRole("button", { name: "Records" }).click();
  await expect(page.getByRole("heading", { name: "Records" })).toBeVisible();
  await expect(page.getByText("Exam · Dec 12, 2026")).toBeVisible();
  await expect(page.getByText("Sound.")).toBeVisible();
  await shot(page, "care-records");

  await page.getByRole("button", { name: "Access" }).click();
  await expect(page.getByRole("heading", { name: "Who has access" })).toBeVisible();
  await expect(page.getByText("Sent to a vet")).toBeVisible();
  await expect(page.getByRole("button", { name: "End access" })).toBeVisible();
  await shot(page, "care-access");

  await page.goto("/administration");
  await expect(page.getByRole("heading", { name: "Ownership claims" })).toBeVisible();
  await page.getByRole("button", { name: "Held for review" }).click();
  await expect(page.getByText("Held together")).toBeVisible();
  await expect(page.getByRole("button", { name: "Verify" })).toHaveCount(2);
  await shot(page, "care-admin-queue");
});

test("a public invite shows only the horse, the breed, and a first name", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "0"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") return route.fulfill({ json: { user: null } });
    if (path.startsWith("/api/public/invites/"))
      return route.fulfill({ json: { invite: { horseName: "Avant Glory", breed: "Thoroughbred", senderFirstName: "Jason" } } });
    return route.fulfill({ json: {} });
  });
  const token = "ab".padEnd(64, "c");
  await page.goto(`/invite/${token}`);
  await expect(page.getByRole("heading", { name: "Avant Glory" })).toBeVisible();
  await expect(page.getByText("Thoroughbred")).toBeVisible();
  await expect(page.getByText("Jason sent you a horse")).toBeVisible();
  await expect(page.getByRole("link", { name: "Join" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.locator(".care-invite")).not.toContainText(/email|phone|registration/i);
});
