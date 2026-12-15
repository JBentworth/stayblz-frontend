import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/opt/cursor/artifacts";

async function expandPapers(page: Page, row?: string) {
  const summary = page.getByRole("button", { name: "Registration & papers" });
  if ((await summary.getAttribute("aria-expanded")) !== "true") await summary.click();
  if (!row) return;
  const inner = page.getByRole("button", { name: row, exact: true });
  if ((await inner.getAttribute("aria-expanded")) !== "true") await inner.click();
}

function formDoc(key: string, title: string, category: string, extra: Record<string, unknown> = {}) {
  return {
    key, title, category, fillable: category === "registration", whoSigns: "The recorded owner signs.",
    fees: [], feeNote: null, rush: category === "registration" ? { amountUsd: 100, label: "$100 rush" } : null,
    prefill: { total: 8, filled: 0, missing: [] }, filing: { status: "draft" },
    submission: {
      methods: [{ type: "mail", address: "AQHA, PO Box 200, Amarillo, TX 79168" }, { type: "email", address: "registration@aqha.org" }],
      methodTypes: ["mail", "email"],
      mailAddress: "AQHA, PO Box 200, Amarillo, TX 79168",
    },
    ...extra,
  };
}

function aqhaDocuments() {
  return {
    breed: "Quarter Horse",
    registry: "AQHA",
    groups: [
      { category: "registration", documents: [formDoc("aqha_registration_application", "REGISTRATION APPLICATION", "registration", { whoSigns: "The owner of the dam at foaling signs box 6. The stallion owner signs the breeder's certificate." })] },
      { category: "membership", documents: [formDoc("aqha_membership", "AQHA MEMBERSHIP", "membership", { whoSigns: "The owner.", feeNote: "Check the current membership fee.", rush: null })] },
      { category: "breeding", documents: [formDoc("aqha_stallion_breeding_report", "STALLION BREEDING REPORT", "breeding", { whoSigns: "The stallion owner.", rush: null })] },
    ],
  };
}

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
  registryDocumented: false,
  ownershipStatus: "claim_pending",
  disclaimer: "Stayblz does not establish legal ownership. Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses).",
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
      return route.fulfill({ status: 201, json: { claim: { id: "44444444-4444-4444-8444-444444444444", horseId: HORSE, status: "claim_pending", evidence: "transfer", breed: "thoroughbred", registry: "", registrationNumber: "", documentName: "", hasFile: false, createdAt: "2026-12-12T00:00:00.000Z" }, disclaimer: horse.disclaimer } });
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
    if (path === `/api/my-horses/${HORSE}/transfers` && method === "GET")
      return route.fulfill({
        json: {
          transfer: {
            id: "abababab-abab-4aba-8aba-abababababab",
            horseId: HORSE,
            sellerId: ME,
            buyerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            status: "staff_approved",
            documentType: "jc_transfer",
            registry: "JC",
            registrationNumber: "TB50",
            documentName: "Ben Bishop",
            hasFile: true,
            sellerConfirmedAt: "2026-12-12T00:00:00.000Z",
            buyerConfirmedAt: "2026-12-12T01:00:00.000Z",
            holdUntil: new Date(Date.now() + 71 * 60 * 60 * 1000).toISOString(),
            completedAt: null,
            createdAt: "2026-12-12T00:00:00.000Z",
          },
          disclaimer: horse.disclaimer,
        },
      });
    if (path === "/api/admin/care/transfers")
      return route.fulfill({
        json: {
          transfers: [
            { id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1", horseId: HORSE, sellerId: ME, buyerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", status: "both_confirmed", documentType: "aqha_transfer", registry: "AQHA", registrationNumber: "QH1", documentName: "April Buyer", hasFile: true, sellerConfirmedAt: "2026-12-12T00:00:00.000Z", buyerConfirmedAt: "2026-12-12T01:00:00.000Z", holdUntil: null, completedAt: null, createdAt: "2026-12-12T00:00:00.000Z" },
            { id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2", horseId: HORSE, sellerId: ME, buyerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", status: "staff_approved", documentType: "jc_transfer", registry: "JC", registrationNumber: "TB50", documentName: "Ben Bishop", hasFile: true, sellerConfirmedAt: "2026-12-12T00:00:00.000Z", buyerConfirmedAt: "2026-12-12T01:00:00.000Z", holdUntil: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString(), completedAt: null, createdAt: "2026-12-12T02:00:00.000Z" },
          ],
          disclaimer: horse.disclaimer,
        },
      });
    if (path === "/api/admin/care/evidence")
      return route.fulfill({
        json: {
          evidence: [
            { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", registry: "AQHA", registrationNumber: "QH9", ownerNameOnRecord: "Ann Archer", event: "registration", source: "registry_email", itemType: "email", matchConfidence: 0.42, ownerHorseId: null, createdAt: "2026-12-12T00:00:00.000Z" },
            { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", registry: "JC", registrationNumber: "TB1", ownerNameOnRecord: "Ann Archer", event: "registration", source: "staff_review", itemType: "certificate", matchConfidence: 0, ownerHorseId: HORSE, createdAt: "2026-12-12T00:00:00.000Z" },
          ],
          disclaimer: horse.disclaimer,
        },
      });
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

async function shot(page: Page, name: string, target = page.locator(".care-page, .care-card").first()) {
  if (!existsSync(ART)) return;
  mkdirSync(ART, { recursive: true });
  await page.addStyleTag({
    content: ".gx-glass,.gx-header,.gx-sidebar{-webkit-backdrop-filter:none !important;backdrop-filter:none !important;} .gx-tabbar,.gx-header{display:none !important;} .cm-horse-page{position:static !important;top:auto !important;bottom:auto !important;left:auto !important;right:auto !important;overflow:visible !important;height:auto !important;max-height:none !important;} .ws-page > * > *, .sb-stagger > *, .gx-page, .care-card { animation: none !important; opacity: 1 !important; }",
  });
  await target.scrollIntoViewIfNeeded();
  await target.screenshot({ path: `${ART}/${name}.png` });
}

test("care network claim, send, records, access, and the admin queue", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 1400 });
  await signedIn(page);
  await page.goto(`/account/horses/${HORSE}/care?panel=claim`);
  await expect(page.getByRole("heading", { name: "Claim ownership" })).toBeVisible();
  await expect(page.getByText("Claim pending").first()).toBeVisible();
  await expect(page.getByText(horse.disclaimer!).first()).toBeVisible();
  await expect(page.getByText("Verified owner")).toHaveCount(0);
  await expect(page.getByText("A self-claim alone stays pending.")).toBeVisible();
  await page.getByRole("button", { name: /Self-claim only/ }).click();
  await page.getByRole("button", { name: "Submit self-claim" }).click();
  await expect(page.getByText("A self-claim stays pending until a Jockey Club or AQHA filing matches.")).toBeVisible();
  await expect(page.getByText(/\$|Pay|price/i)).toHaveCount(0);

  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("button", { name: "View only" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Edit records", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Edit records and bill/ })).toBeDisabled();
  await expect(page.getByText("A pending claim can share View only.")).toBeVisible();
  await page.getByRole("group", { name: "Who" }).getByRole("button", { name: "Vet" }).click();
  await page.getByLabel("Or phone").fill("4055550100");
  await page.locator("form").getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Share this link yourself")).toBeVisible();
  await expect(page.getByRole("link", { name: "Text it from my phone" })).toHaveAttribute("href", /sms:\?&body=/);
  await expect(page.getByRole("button", { name: "Copy" })).toBeVisible();

  await page.locator(".care-tabs").getByRole("button", { name: "Records", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Records" })).toBeVisible();
  await expect(page.getByText("Exam · Dec 12, 2026")).toBeVisible();
  await expect(page.getByText("Sound.")).toBeVisible();
  await expect(page.getByText(/\$|Pay|price/i)).toHaveCount(0);

  await page.locator(".care-tabs").getByRole("button", { name: "Access", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Who has access" })).toBeVisible();
  await expect(page.getByText("Sent to a vet")).toBeVisible();
  await expect(page.getByRole("button", { name: "End access" })).toBeVisible();

  await page.locator(".care-tabs").getByRole("button", { name: "Transfer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Transfer ownership" })).toBeVisible();
  await expect(page.getByText(horse.disclaimer!).first()).toBeVisible();
  await expect(page.getByRole("list", { name: "Transfer status" }).getByText("72-hour hold")).toBeVisible();
  await expect(page.getByText(/\d+ hours \d+ minutes left/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Dispute" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Interactive Registration" })).toHaveAttribute("href", "https://registry.jockeyclub.com");
  await page.goto("/administration");
  await expect(page.getByRole("heading", { name: "Ownership claims" })).toBeVisible();
  await page.getByRole("button", { name: "Held for review" }).click();
  await expect(page.getByText("Held together")).toBeVisible();
  await expect(page.getByRole("button", { name: "Document" })).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Ownership transfers" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Freeze" })).toBeVisible();
  await expect(page.getByText("Confidence 42%")).toBeVisible();
  await expect(page.getByText("Confirmation email")).toBeVisible();
  await expect(page.getByText(/^Certificate/)).toBeVisible();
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

test("a Quarter Horse foal lists AQHA documents and opens a prefilled registration draft", async ({ page }) => {
  const foal = "32323232-3232-4232-8232-323232323232";
  await page.setViewportSize({ width: 1100, height: 1400 });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member", email: "jason@example.com" };
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
    if (path === `/api/community/horses/${foal}`)
      return route.fulfill({
        json: {
          horse: {
            id: foal,
            ownerId: ME,
            name: "April Foal",
            breed: "Quarter Horse",
            sex: "filly",
            foaledYear: 2026,
            color: "Sorrel",
            sire: "Khozan",
            dam: "Shes Got the Look",
            status: "retired",
            trainer: "",
            location: "Texas",
            description: "",
            owned: false,
            registryDocumented: false,
            breedConfirmed: false,
            breedConfirmationNeeded: true,
            forwardingAddress: "april-foal@papers.stayblz-app.com",
            disclaimer: "Stayblz does not establish legal ownership. Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses).",
            mine: true,
            role: "lead",
            visibility: "members",
            coverImageId: null,
            stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
            createdAt: "2026-04-01T00:00:00.000Z",
            updatedAt: "2026-04-01T00:00:00.000Z",
            images: [],
            records: [],
            owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
          },
        },
      });
    if (path.startsWith(`/api/community/horses/${foal}/posts`)) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${foal}/filings/documents`)
      return route.fulfill({
        json: {
          documents: [
            {
              id: "aqha-registration-application",
              registry: "AQHA",
              breed: "Quarter Horse",
              document: "Registration Application",
              category: "foal registration",
              officialLink: "https://www.aqha.com/registration",
              whoSigns: "The owner of the dam at foaling signs box 6. The stallion owner signs the breeder's certificate.",
              attachments: ["Photos: front, rear, both sides, and a three-quarter view", "Fee"],
              fees: "Member fees step up with the foal's age.",
              deadlines: "The fee tier is the horse's age on the day AQHA receives the application.",
              destination: { portal: "myAQHA online registration", mail: "AQHA, PO Box 200, Amarillo, TX 79168", email: "registration@aqha.org" },
              notes: ["The dam owner files this for a foal."],
              confidence: "confirmed",
              rush: { usd: 100, shipping: [{ id: "none", label: "No rush shipping", usd: 0 }, { id: "two-day", label: "2-day, US", usd: 20 }, { id: "overnight-us", label: "Overnight, US", usd: 35 }, { id: "overnight-intl", label: "Overnight, international", usd: 75 }] },
            },
            {
              id: "aqha-membership",
              registry: "AQHA",
              breed: "Quarter Horse",
              document: "AQHA Membership",
              category: "membership",
              officialLink: "https://www.aqha.com/aqha-fees",
              whoSigns: "The owner.",
              attachments: ["Membership fee"],
              fees: "Check the current membership fee.",
              deadlines: "Required before a horse can be registered or transferred.",
              destination: { portal: "myAQHA", mail: "AQHA, PO Box 200, Amarillo, TX 79168", email: null },
              notes: ["The buyer's name must match the AQHA membership exactly."],
              confidence: "confirmed",
            },
            {
              id: "aqha-stallion-breeding-report",
              registry: "AQHA",
              breed: "Quarter Horse",
              document: "Stallion Breeding Report",
              category: "stallion breeding report",
              officialLink: "https://www.aqha.com/-/stallion-breeding-reports",
              whoSigns: "The stallion owner.",
              attachments: ["Mare list"],
              fees: "Check current fee",
              deadlines: "Due after the breeding year.",
              destination: { portal: "myAQHA", mail: "AQHA, PO Box 200, Amarillo, TX 79168", email: null },
              confidence: "unconfirmed",
            },
            {
              id: "jc-foal-registration",
              registry: "The Jockey Club",
              breed: "Thoroughbred",
              document: "Foal Registration Application",
              category: "foal registration",
              officialLink: "https://registry.jockeyclub.com",
              whoSigns: "The foal owner.",
              attachments: ["Four color photographs"],
              fees: "Unconfirmed.",
              deadlines: "Within one year of foaling.",
              destination: { portal: "Interactive Registration", mail: "The Jockey Club Registry Office, Lexington, KY", email: null },
              confidence: "unconfirmed",
            },
          ],
        },
      });
    if (path === `/api/my-horses/${foal}/registry-inbox`)
      return route.fulfill({ json: { address: "reg-" + "ab".repeat(16) + "@stayblz-app.com" } });
    if (path === `/api/my-horses/${foal}/registry-documents`) return route.fulfill({ json: aqhaDocuments() });
    if (path === "/api/registry-memberships")
      return route.fulfill({
        json: {
          memberships: [
            { registry: "AQHA", memberId: "841122", expiresOn: "2024-01-01", membershipType: "Annual" },
            { registry: "JC", memberId: "IR-19", expiresOn: "2027-06-01", membershipType: "Annual" },
          ],
        },
      });
    return route.fulfill({ json: {} });
  });

  await page.goto(`/community/horses/${foal}`);
  await expect(page.getByText("Verified owner")).toHaveCount(0);
  await expandPapers(page, "Breed confirmation");
  await expect(page.getByRole("button", { name: "Breed not yet confirmed by registry" })).toBeVisible();
  await page.getByRole("button", { name: "Breed not yet confirmed by registry" }).click();
  const sheet = page.getByRole("dialog", { name: "Confirm April Foal's breed" });
  await expect(sheet.getByText("Stayblz does not establish legal ownership.")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Upload certificate" })).toBeVisible();
  await expect(sheet.getByText("reg-" + "ab".repeat(16) + "@stayblz-app.com")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(sheet.getByText("Forward the registry's confirmation to this address from your own mail.")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Registry forms" }).click();
  await expect(page.getByRole("heading", { name: "AQHA forms" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Register" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Registration Application/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /AQHA Membership/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /Stallion Breeding Report/i })).toBeVisible();
  await expect(page.getByText("Foal Registration Application")).toHaveCount(0);
  await expect(page.getByText("Jockey Club forms")).toHaveCount(0);
  await expect(page.getByText("Check current fee").first()).toBeVisible();
  await expect(page.getByText("$75", { exact: true })).toHaveCount(0);
  await expect(page.getByText("$145", { exact: true })).toHaveCount(0);
  const application = page.getByRole("button", { name: /Registration Application/i });
  await expect(application).toBeVisible({ timeout: 4000 });
  await application.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await application.click({ timeout: 4000 });
  const draft = page.getByRole("dialog");
  await expect(draft.getByRole("heading", { name: "Registration Application" })).toBeVisible();
  await expect(draft.getByRole("heading", { name: "Four photos" })).toBeVisible();
  await expect(draft.getByText("0/4")).toBeVisible();
  await expect(draft.getByRole("button", { name: "Regular" })).toHaveCount(0);
  await expect(draft.getByRole("button", { name: "Mark submitted" })).toHaveCount(0);
  await expect(page.getByText("Verified owner")).toHaveCount(0);

  await page.goto("/account/preferences");
  const card = page.locator("#registry-memberships-title").locator("xpath=ancestor::section[1]");
  await expect(card.getByRole("heading", { name: "Registry memberships" })).toBeVisible();
  await expect(card.getByText("Lapsed")).toBeVisible();
  await expect(card.getByText("Current")).toBeVisible();
  await expect(card.getByRole("link", { name: "Renew on AQHA" }).first()).toHaveAttribute("href", "https://www.aqha.com/aqha-fees");
  await expect(card.getByText("Renew for $70 and save $70")).toBeVisible();
  await expect(card.getByRole("link", { name: "Renew with The Jockey Club" })).toHaveAttribute("href", "https://registry.jockeyclub.com");
});

test("mobile screenshot set", async ({ page }) => {
  const cardHorse = "32323232-3232-4232-8232-323232323232";
  const disclaimer = "Stayblz does not establish legal ownership. Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses).";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "admin", email: "jason@example.com" };
  const person = { id: ME, name: "Jason Berry", headline: "Owner", me: true, horses: 1, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true, lastActive: null, joinedAt: null };
  const listed = {
    id: cardHorse, ownerId: ME, name: "April Foal", breed: "Quarter Horse", sex: "filly", foaledYear: 2026, color: "Sorrel", sire: "Khozan", dam: "Shes Got the Look", status: "retired", trainer: "", location: "Texas", description: "", owned: false, registryDocumented: false, breedConfirmed: false, breedConfirmationNeeded: true, disclaimer, mine: true, role: "lead", visibility: "members", coverImageId: null, stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null }, createdAt: "2026-04-01T00:00:00.000Z", updatedAt: "2026-04-01T00:00:00.000Z",
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
    if (path === "/api/community/me") return route.fulfill({ json: { settings: { headline: "Owner", inventoryVisibility: "members", showEarnings: true, listed: true }, person } });
    if (path === `/api/community/people/${ME}/horses`) return route.fulfill({ json: { horses: [listed], restricted: false } });
    if (path === `/api/community/horses/${HORSE}`)
      return route.fulfill({ json: { horse: { ...horse, ownershipStatus: "claim_pending", disclaimer, breedConfirmed: true, breedConfirmationNeeded: false, images: [], records: [], owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true } } } });
    if (path.startsWith(`/api/community/horses/${HORSE}/posts`) || path.startsWith(`/api/community/horses/${cardHorse}/posts`)) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/community/horses/${cardHorse}`)
      return route.fulfill({ json: { horse: { ...listed, images: [], records: [], owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true } } } });
    if (path === `/api/my-horses/${HORSE}/transfers`)
      return route.fulfill({ json: { transfer: { id: "abababab-abab-4aba-8aba-abababababab", horseId: HORSE, sellerId: ME, buyerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", status: "staff_approved", documentType: "jc_transfer", registry: "JC", registrationNumber: "TB50", documentName: "Ben Bishop", hasFile: true, sellerConfirmedAt: "2026-12-12T00:00:00.000Z", buyerConfirmedAt: "2026-12-12T01:00:00.000Z", holdUntil: new Date(Date.now() + 71 * 60 * 60 * 1000).toISOString(), completedAt: null, createdAt: "2026-12-12T00:00:00.000Z" }, disclaimer } });
    if (path === `/api/my-horses/${cardHorse}/filings/documents`)
      return route.fulfill({ json: { documents: [{ id: "aqha-registration-application", registry: "AQHA", breed: "Quarter Horse", document: "Registration Application", category: "foal registration", officialLink: "https://www.aqha.com/registration", whoSigns: "The owner of the dam at foaling signs.", attachments: ["Photos: front, rear, both sides, and a three-quarter view"], fees: "Member fees step up with the foal's age.", deadlines: "The fee tier is the horse's age when AQHA receives the application.", destination: { portal: "myAQHA online registration", mail: "AQHA, PO Box 200, Amarillo, TX 79168", email: "registration@aqha.org" }, notes: ["The dam owner files this for a foal."], confidence: "confirmed", rush: { usd: 100, shipping: [{ id: "none", label: "No rush shipping", usd: 0 }, { id: "overnight-us", label: "Overnight, US", usd: 35 }] } }] } });
    if (path === `/api/my-horses/${cardHorse}/registry-documents`) return route.fulfill({ json: aqhaDocuments() });
    if (path === `/api/my-horses/${cardHorse}/registry-inbox`)
      return route.fulfill({ json: { address: "reg-" + "ab".repeat(16) + "@stayblz-app.com" } });
    if (path === "/api/registry-memberships")
      return route.fulfill({ json: { memberships: [{ id: "m1", registry: "AQHA", memberId: "841122", expiresOn: "2024-01-01", term: "12-month", status: "lapsed", renewal: { cost: "12-month $70", href: "https://www.aqha.com/aqha-fees" } }, { id: "m2", registry: "JC", memberId: "IR-19", expiresOn: "2027-06-01", term: "12-month", status: "current" }] } });
    if (path === "/api/admin/care/claims") return route.fulfill({ json: { claims: [], disclaimer } });
    if (path === "/api/admin/care/transfers")
      return route.fulfill({ json: { transfers: [{ id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1", horseId: HORSE, sellerId: ME, buyerId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", status: "both_confirmed", documentType: "aqha_transfer", registry: "AQHA", registrationNumber: "QH1", documentName: "April Buyer", hasFile: true, sellerConfirmedAt: null, buyerConfirmedAt: null, holdUntil: null, completedAt: null, createdAt: "2026-12-12T00:00:00.000Z" }], disclaimer } });
    if (path === "/api/admin/care/evidence")
      return route.fulfill({ json: { evidence: [{ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", registry: "AQHA", registrationNumber: "QH9", ownerNameOnRecord: "Ann Archer", event: "registration", source: "certificate_upload", itemType: "certificate", needsReview: true, ownerMismatch: false, authentication: "unverified", matchConfidence: 0.42, ownerHorseId: null, createdAt: "2026-12-12T00:00:00.000Z" }], disclaimer } });
    if (path === "/api/admin/stables") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/admin/accounts") return route.fulfill({ json: { accounts: [] } });
    if (path === "/api/admin/events") return route.fulfill({ json: { events: [] } });
    return route.fulfill({ json: {} });
  });

  await page.goto(`/community/horses/${HORSE}`);
  const identity = page.locator(".cm-horse-identity");
  await expect(identity.getByText("Claim pending")).toBeVisible();
  await expect(identity.getByText(disclaimer)).toBeVisible();
  await shot(page, "horse-profile-ownership", identity);

  await page.goto(`/account/horses/${HORSE}/care?panel=transfer`);
  await expect(page.getByRole("button", { name: "Dispute" })).toBeVisible();
  await shot(page, "transfer-timeline", page.locator("#care-transfer-title").locator("xpath=ancestor::section[1]"));

  await page.goto("/administration");
  await expect(page.getByRole("heading", { name: "Ownership transfers" })).toBeVisible();
  await expect(page.getByText("Certificate · AQHA QH9")).toBeVisible();
  await shot(page, "admin-queue", page.locator("#care-admin"));

  await page.goto(`/community/horses/${cardHorse}`);
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expandPapers(page, "Registry forms");
  await expect(page.getByRole("heading", { name: "AQHA forms" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Register" })).toHaveCount(0);
  if (existsSync(ART)) {
    mkdirSync(ART, { recursive: true });
    await page.addStyleTag({ content: ".gx-header,.gx-sidebar,.gx-tabbar,.gx-shell.has-tabbar::after{position:static !important}.cm-horse-page{position:static !important;inset:auto !important;height:auto !important;overflow:visible !important}" });
    await page.screenshot({ path: `${ART}/registry-register-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: `${ART}/registry-register-1280.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.getByRole("button", { name: /Registration Application/i }).click();
  const draft = page.getByRole("dialog");
  await expect(draft.getByRole("heading", { name: "Four photos" })).toBeVisible();
  await expect(draft.getByRole("button", { name: /Rush/ })).toHaveCount(0);
  await expect(draft.getByRole("button", { name: "Mark submitted" })).toHaveCount(0);
  await shot(page, "register-filing-rush", draft);

  await page.goto("/account/horses");
  const horseCard = page.locator("article.cm-horse");
  await expect(horseCard.getByRole("link", { name: "File next" })).toHaveCount(0);
  await expect(horseCard.getByText("Sire")).toBeVisible();
  await expect(horseCard.getByText("Khozan")).toBeVisible();
  await shot(page, "breed-notifier-card", horseCard);

  await page.goto(`/community/horses/${cardHorse}`);
  await expandPapers(page, "Breed confirmation");
  await page.getByRole("button", { name: "Breed not yet confirmed by registry" }).click();
  const sheet = page.getByRole("dialog", { name: "Confirm April Foal's breed" });
  await expect(sheet.getByRole("button", { name: "Upload certificate" })).toBeVisible();
  await expect(sheet.getByText("reg-" + "ab".repeat(16) + "@stayblz-app.com")).toBeVisible();
  await shot(page, "breed-confirm-sheet", sheet);

  await page.goto("/account/preferences");
  const memberships = page.locator("#registry-memberships-title").locator("xpath=ancestor::section[1]");
  await expect(memberships.getByText("Lapsed")).toBeVisible();
  await expect(memberships.getByText("Renew for $70 and save $70")).toBeVisible();
  await shot(page, "registry-memberships", memberships);
});

test("filing screen at phone width", async ({ page }) => {
  const cardHorse = "32323232-3232-4232-8232-323232323232";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member", email: "jason@example.com" };
  let photoCheck: "ok" | "issue" | "missing" = "ok";
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
    if (path === "/api/features") return route.fulfill({ json: { ownershipStates: true, transfers: true, breedConfirmation: true, registryMemberships: true, registryFilings: true } });
    if (path === `/api/community/horses/${cardHorse}`)
      return route.fulfill({
        json: {
          horse: {
            id: cardHorse, ownerId: ME, name: "April Foal", breed: "Quarter Horse", sex: "filly", foaledYear: 2026, color: "Sorrel", sire: "Khozan", dam: "Shes Got the Look", status: "retired", trainer: "", location: "Texas", description: "", owned: false, registryDocumented: false, breedConfirmed: true, breedConfirmationNeeded: false, mine: true, role: "lead", visibility: "members", coverImageId: null, stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null }, createdAt: "2026-04-01T00:00:00.000Z", updatedAt: "2026-04-01T00:00:00.000Z", images: [], records: [], owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
          },
        },
      });
    if (path.startsWith(`/api/community/horses/${cardHorse}/posts`)) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${cardHorse}/filings/documents`)
      return route.fulfill({ json: { documents: [{ id: "aqha-registration-application", registry: "AQHA", breed: "Quarter Horse", document: "Registration Application", category: "foal registration", officialLink: "https://www.aqha.com/registration", whoSigns: "The owner of the dam at foaling signs.", attachments: ["Photos: front, rear, both sides, and a three-quarter view"], fees: "Member fees step up with the foal's age.", deadlines: "The fee tier is the horse's age when AQHA receives the application.", destination: { portal: "myAQHA", mail: "AQHA, PO Box 200, Amarillo, TX 79168", email: null }, confidence: "confirmed" }] } });
    if (path === `/api/my-horses/${cardHorse}/registry-documents`) return route.fulfill({ json: aqhaDocuments() });
    if (path === "/api/registry-memberships")
      return route.fulfill({ json: { memberships: [{ id: "m1", registry: "AQHA", memberId: "841122", expiresOn: "2024-01-01", term: "12-month", status: "lapsed", renewal: { href: "https://www.aqha.com/aqha-fees" } }] } });
    if (path === `/api/my-horses/${cardHorse}/filing-photos/check`) {
      if (photoCheck === "missing") return route.fulfill({ status: 404, json: {} });
      if (photoCheck === "issue") return route.fulfill({ json: { ok: false, issues: ["legs_hidden", "too_dark"] } });
      return route.fulfill({ json: { ok: true, issues: [] } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto(`/community/horses/${cardHorse}`);
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "April Foal", exact: true })).toBeVisible();
  await expandPapers(page, "Registry forms");
  await expect(page.getByRole("heading", { name: "AQHA forms" })).toBeVisible();
  const sheet = await page.locator(".cm-horse-page").boundingBox();
  const bar = await page.locator(".gx-tabbar").boundingBox();
  const header = await page.locator(".gx-header").boundingBox();
  expect(sheet && bar && sheet.y + sheet.height).toBeLessThanOrEqual((bar?.y ?? 0) + 1);
  expect(sheet && header && sheet.y).toBeGreaterThanOrEqual((header?.y ?? 0) + (header?.height ?? 0) - 1);
  await page.getByRole("button", { name: /Registration Application/i }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Four photos" })).toBeVisible();
  await expect(dialog.getByText("0/4")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Mark submitted" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /Rush/ })).toHaveCount(0);
  const tiles = await dialog.locator(".fw-tile").all();
  const heights = await Promise.all(tiles.map((tile) => tile.evaluate((el) => Math.round(el.getBoundingClientRect().height))));
  expect(heights).toHaveLength(4);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  if (existsSync(ART)) {
    mkdirSync(ART, { recursive: true });
    await page.screenshot({ path: `${ART}/register-photo-checklist.png`, fullPage: true });
    await page.screenshot({ path: `${ART}/registry-register-390.png`, fullPage: true });
  }
});

test("a feature flag off hides that feature, and a failed features read leaves them on", async ({ page }) => {
  const cardHorse = "32323232-3232-4232-8232-323232323232";
  const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member", email: "jason@example.com" };
  const horse = {
    id: cardHorse, ownerId: ME, name: "April Foal", breed: "Quarter Horse", sex: "filly", foaledYear: 2026, color: "Sorrel", sire: "Khozan", dam: "Shes Got the Look", status: "retired", trainer: "", location: "Texas", description: "", owned: false, registryDocumented: false, breedConfirmed: false, breedConfirmationNeeded: true, mine: true, role: "lead", visibility: "members", coverImageId: null, stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null }, createdAt: "2026-04-01T00:00:00.000Z", updatedAt: "2026-04-01T00:00:00.000Z", images: [], records: [], owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
  };
  async function install(target: Page, features: "off" | "down") {
    await target.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
    await target.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
      if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
      if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
      if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
      if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
      if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
      if (path === "/api/features") {
        if (features === "down") return route.fulfill({ status: 500, json: {} });
        return route.fulfill({ json: { ownershipStates: false, transfers: false, breedConfirmation: false, registryMemberships: false, registryFilings: false, registryDocumentCenter: false } });
      }
      if (path === `/api/community/horses/${cardHorse}`) return route.fulfill({ json: { horse } });
      if (path.startsWith(`/api/community/horses/${cardHorse}/posts`)) return route.fulfill({ json: { posts: [], next: null } });
      return route.fulfill({ json: {} });
    });
  }
  await install(page, "off");
  await page.goto(`/community/horses/${cardHorse}`);
  await expect(page.getByRole("heading", { name: "April Foal", exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Register" })).toHaveCount(0);
  await expect(page.getByText("Breed not yet confirmed by registry")).toHaveCount(0);
  await expect(page.getByText("Stayblz does not establish legal ownership.")).toHaveCount(0);

  const up = await page.context().newPage();
  await install(up, "down");
  await up.goto(`/community/horses/${cardHorse}`);
  await expect(up.getByRole("heading", { name: "April Foal", exact: true })).toBeVisible();
  await expect(up.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expandPapers(up, "Registry forms");
  await expandPapers(up, "Breed confirmation");
  await expect(up.getByRole("heading", { name: "Registry forms" })).toBeVisible();
  await expect(up.getByRole("tab", { name: "Register" })).toHaveCount(0);
  await expect(up.getByText("Breed not yet confirmed by registry")).toBeVisible();
  await expect(up.getByText("Stayblz does not establish legal ownership.").first()).toBeVisible();
  await up.close();
});
