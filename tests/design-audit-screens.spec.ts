import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HORSE = "h1111111-1111-4111-8111-111111111111";
const STALLION = "s1111111-1111-4111-8111-111111111111";
const INVOICE = "i1111111-1111-4111-8111-111111111111";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

const user = {
  id: ME,
  username: "jason",
  displayName: "Jason Berry",
  role: "admin",
  platformRole: "admin",
  actingRole: null,
  email: "jason@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Jason", lastName: "Berry", country: "US", racingRole: "owner" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const STATUSES = ["racing", "breeding", "retired", "for_sale", "training"] as const;
const NAMES = ["Shanghai Tariff", "Bundle Doe", "Open Me a Corona", "Midnight Ledger", "Quiet Line"];

function horses95() {
  return Array.from({ length: 95 }, (_, index) => {
    const status = STATUSES[index % STATUSES.length];
    const photo = index % 3 !== 0;
    return {
      id: index === 0 ? HORSE : `h${String(index).padStart(7, "0")}-1111-4111-8111-111111111111`,
      ownerId: ME,
      name: index < NAMES.length ? NAMES[index] : `Barn Horse ${index + 1}`,
      breed: index % 2 ? "Thoroughbred" : "Quarter Horse",
      sex: index % 2 ? "mare" : "gelding",
      foaledYear: 2012 + (index % 12),
      color: "Bay",
      sire: index % 2 ? "Tapit" : "First Moonflash",
      dam: index % 2 ? "Stormy Sunday" : "Bundle",
      damSire: "Storm Cat",
      status,
      trainer: "Supreme Q Racing",
      location: "Kentucky",
      description: "",
      visibility: "inherit",
      coverImageId: photo ? `img-${index}` : null,
      imageCount: photo ? 1 : 0,
      stats: { starts: index % 9, wins: index % 4, places: 1, shows: 0, earningsCents: 120000 + index * 1000, lastRace: "2026-11-02" },
      mine: true,
      role: "lead",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: `2026-12-${String((index % 28) + 1).padStart(2, "0")}T00:00:00Z`,
    };
  });
}

const HORSES = horses95();

const horseDetail = {
  ...HORSES[0],
  images: [],
  records: [
    { id: "r1", raceDate: "2026-11-02", track: "Churchill Downs", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 1, fieldSize: 8, earningsCents: 54000, notes: "" },
  ],
  owner: { id: ME, name: "Jason Berry", headline: "", isFollowing: false, me: true },
};

const stallion = {
  id: STALLION,
  name: "Ledger Line",
  breed: "thoroughbred",
  foaled: 2017,
  color: "Bay",
  heightIn: 65,
  country: "US",
  sire: "Northern Ledger",
  dam: "Quiet Line",
  damSire: "Big Sire",
  farm: "Hillcrest Farm",
  location: "Versailles, Kentucky",
  region: "US-KY",
  seasonYear: 2026,
  fee: 750000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  availability: "open",
  methods: ["live_cover"],
  firstSeason: 2022,
  ownerName: "Olive Owner",
  raceRecord: { starts: 12, wins: 5, places: 3, shows: 1, earnings: 85000000, currency: "USD" },
  featured: false,
  saves: 3,
  saved: false,
  mine: false,
  status: "published",
  cover: { id: "p1", kind: "photo", poster: false },
  photoCount: 2,
  videoCount: 0,
  publishedAt: "2026-11-20T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  runners: 2,
  registry: "The Jockey Club",
  registration: "TJC123",
  feeNote: "Payable September 1",
  bookingFee: 50000,
  shippingNote: "",
  programs: "",
  pedigree: { s: "Northern Ledger", d: "Quiet Line", ss: "Old Ledger", sd: "Old Mare", ds: "Big Sire", dd: "Line Dam" },
  highlights: ["Won a 9-furlong stakes on dirt"],
  genetics: {},
  fertilityRate: 82,
  fertilityNote: "",
  description: "A sound, kind horse.",
  inquiriesOpen: true,
  racingHorseId: null,
  racing: null,
  hiddenReason: "",
  media: [{ id: "p1", kind: "photo", width: 1, height: 1, duration: null, poster: false }],
  documents: [],
  offspring: { named: 0, runners: 0, winners: 0, stakesWinners: 0, gradedWinners: 0, starts: 0, wins: 0, places: 0, shows: 0, earnings: [], surfaces: [], winDistance: null, from: null, to: null, top: [], crosses: [] },
  owner: null,
};

async function seed(page: Page, theme: "light" | "dark" = "light") {
  mkdirSync(ARTIFACTS, { recursive: true });
  await page.addInitScript(({ themeName, snapshot }) => {
    localStorage.setItem("stayblz.theme", themeName);
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(snapshot));
    localStorage.setItem("stayblz.account-owner", snapshot.id);
  }, { themeName: theme, snapshot: { id: user.id, username: user.username, displayName: user.displayName, role: user.role, platformRole: user.platformRole } });
  await page.route("**/api/**", (route) => fulfill(route));
  await page.route("**/api/community/media/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG }));
  await page.route("**/api/public/stallions/media/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG }));
}

async function fulfill(route: Route) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
  if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user, passSeconds: 3600 });
  if (path === "/api/features") {
    return json({
      aiCollections: true,
      bankLink: true,
      sms: true,
      smsSelfServeNumbers: true,
      nominationsCalendar: true,
      ownershipStates: true,
      alertSettings: true,
      horseCareerSummary: false,
    });
  }
  if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] });
  if (path === "/api/community/me") {
    return json({
      settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
      person: { id: ME, name: "Jason Berry", headline: "", me: true, horses: 95, starts: 200, wins: 40, earningsCents: 9000000, followers: 12, followingCount: 3, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
    });
  }
  if (path === `/api/community/people/${ME}/horses`) return json({ horses: HORSES, restricted: false });
  if (path === `/api/community/horses/${HORSE}`) return json({ horse: horseDetail });
  if (path === `/api/community/horses/${HORSE}/posts`) return json({ posts: [], next: null });
  if (path === "/api/community/horse-invites") return json({ invites: [] });
  if (path === "/api/inventory/my-horses") {
    return json({ horses: HORSES.slice(0, 8).map((horse) => ({ ownerHorseId: horse.id, id: horse.id, alreadyLinked: horse.name === "Shanghai Tariff" })) });
  }
  if (path === `/api/public/stallions/${STALLION}`) return json({ stallion });
  if (path === "/api/public/stallions") return json({ stallions: [stallion], total: 1, facets: { breeds: [], regions: [] } });
  if (path === "/api/workspace/billing/overview") {
    return json({
      role: "owner",
      stableName: "Supreme Q Racing",
      settings: { mode: "test", payoutDelayDays: 2, fees: { card: { bps: 0, fixed: 0, cap: 0 }, bank: { bps: 0, fixed: 0, cap: 0 }, keyed: { bps: 0, fixed: 0, cap: 0 }, reader: { bps: 0, fixed: 0, cap: 0 } } },
      merchant: { stable_id: STABLE, status: "active", charges_enabled: true, legal_name: "Supreme Q Racing", business_type: "company", email: "", phone: "", statement_name: "SUPREME", payout: { bankName: "Bank", last4: "6789" }, invoice_prefix: "SQR", next_number: 6, terms_days: 15, default_memo: "", accept_card: true, accept_bank: true, test: true },
      balance: { available: 0, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
      invoices: { drafts: 0, open: 1, openTotal: 68000, overdue: 1, overdueTotal: 68000, paid30: 0 },
      charges: { unbilled: 2, unbilledTotal: 15000 },
      clients: 2,
      recentPayments: [],
    });
  }
  if (path === "/api/workspace/billing/invoices") return json({ invoices: [] });
  if (path === `/api/workspace/billing/invoices/${INVOICE}`) {
    return json({
      invoice: {
        id: INVOICE,
        number: "SQR-0001",
        issuer: "stable",
        kind: "stable",
        status: "open",
        stableId: STABLE,
        stableName: "Supreme Q Racing",
        clientId: "c1",
        from: { name: "Supreme Q Racing", email: "", phone: "" },
        billTo: { name: "Saul Mendoza", email: "saul@example.test", phone: "" },
        subtotal: 68000,
        discount: 0,
        couponCode: null,
        taxRateBps: 0,
        tax: 0,
        total: 68000,
        paid: 0,
        refunded: 0,
        due: 68000,
        allowCard: true,
        allowBank: true,
        memo: "",
        dueOn: "2026-12-20",
        issuedAt: "2026-12-01T12:00:00Z",
        paidAt: null,
        voidedAt: null,
        periodStart: null,
        periodEnd: null,
        inFlight: false,
        createdAt: "2026-12-01T12:00:00Z",
        payToken: "c".repeat(64),
        payments: [],
        lines: [{ id: "l1", category: "board", description: "Board", quantity: 1, unit: 68000, shareBps: null, taxable: false, amount: 68000, horseId: null, horseName: "", serviceOn: null, chargeId: null }],
        events: [],
        test: true,
        livemode: false,
      },
    });
  }
  if (path === "/api/workspace/billing/charges") {
    return json({
      charges: [
        { id: "ch1", serviceOn: "2026-12-02", category: "board", description: "Board", quantity: 1, unit: 7500, amount: 7500, horseId: HORSE, horseName: "Shanghai Tariff", clientId: "c1", billed: false },
      ],
    });
  }
  if (path === "/api/workspace/billing/clients") return json({ clients: [{ id: "c1", name: "Saul Mendoza", email: "saul@example.test", phone: "", company: "", notes: "", archived: false }] });
  if (path === "/api/workspace/billing/horses") return json({ horses: [{ id: HORSE, name: "Shanghai Tariff" }] });
  if (path === "/api/workspace/billing/collections") {
    return json({
      summary: { outstandingCents: 125000, clients: 2, attention: 1, sentence: "You're owed $1,250.00 across 2 clients; 1 needs attention" },
      aging: { current: 25000, d1_30: 0, d31_60: 100000, d61_90: 0, d90: 0 },
      trend: "Up $100.00 from last week",
      chase: [{ clientId: "ada", clientName: "Ada Owens", balanceCents: 100000, days: 46, risk: "at_risk", reason: "A balance is 46 days past due.", numbers: ["BR-0008"], imported: false, held: false }],
      activity: [],
      settings: { enabled: false, includeImported: false, includeHeld: false, cadenceDays: [-3, 0, 7, 14, 30], quietStartHour: 20, quietEndHour: 8, sms: false },
      digest: "You're owed $1,250.00 across 2 clients; 1 needs attention",
    });
  }
  if (path === "/api/workspace/billing/feature-consents") {
    return json({
      hasPaymentMethod: true,
      features: [{ featureKey: "bank_link", title: "Stayblz Bank & Profit Linking", description: "", priceSummary: "$9.00 per month", priceCents: 900, billingUnit: "monthly", termsVersion: "2026-12-17", approved: true, acceptedAt: "2026-12-17T00:00:00Z", acceptedByUserId: ME }],
    });
  }
  if (path === "/api/workspace/billing/bank/accounts") {
    return json({
      categories: [{ id: "feed", label: "Feed", kind: "expense" }, { id: "purses", label: "Purses", kind: "income" }],
      loginRequired: false,
      items: [{ id: "item-1", institution_name: "First Platypus Bank", status: "ok", last_synced_at: "2026-12-02T15:00:00Z" }],
      accounts: [{ id: "acc-1", item_id: "item-1", name: "Operating", mask: "4412", subtype: "checking", current_cents: 2500000, available_cents: 2400000 }],
      horses: [{ id: HORSE, name: "Shanghai Tariff" }],
    });
  }
  if (path === "/api/workspace/billing/bank/transactions") {
    return json({
      transactions: [{ id: "txn-1", name: "County purse", merchantName: "County", amountCents: -450000, bookedOn: "2026-12-02", category: "purses", horseId: HORSE, personal: false, excluded: false, pending: false, suggestion: null }],
    });
  }
  if (path === "/api/workspace/billing/bank/profit") {
    return json({ incomeCents: 450000, expenseCents: 80000, netCents: 370000, months: [{ month: "2026-12", incomeCents: 450000, expenseCents: 80000, netCents: 370000 }], expenses: [{ category: "feed", cents: 80000 }], horses: [{ id: HORSE, name: "Shanghai Tariff", netCents: 370000 }] });
  }
  if (path === "/api/workspace/billing/sms/number/status") {
    return json({ status: "inactive", mode: "pool", hasNumber: false, from: null, monthlyFeeCents: 500, priceCentsPerSegment: 5, missing: [], termsVersion: "2026-12-17" });
  }
  if (path === "/api/auth/passkeys") return json({ passkeys: [] });
  if (path === "/api/notifications/settings") {
    return json({ enabled: true, chatMessages: true, chatMentions: true, chatReactions: true, chatRequests: true, previews: true, sound: true, paddockCalls: true, promptedAt: "2026-12-01T00:00:00Z", devices: 1 });
  }
  if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
  if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
  if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
  if (path.startsWith("/api/nominations")) return json({ items: [], deadlines: [] });
  if (path.startsWith("/api/formfav") || path.startsWith("/api/racing")) return json({ meetings: [], horses: [], races: [], results: [] });
  if (path === "/api/growth") return json({ steps: [] });
  return json({});
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png`, fullPage: false });
}

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
}

test.describe.configure({ timeout: 180_000 });

test("My horses with 95 horses is usable on a phone and desktop", async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "My horses", level: 1 })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("YOUR ACCOUNT")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Account sections" })).toHaveCount(0);
  await expect(page.getByPlaceholder("Search your horses")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a horse" }).first()).toBeVisible();
  await expect(page.locator(".cm-horse")).toHaveCount(95);
  await expect(page.getByRole("switch", { name: /Share with Supreme Q Racing/ }).first()).toBeVisible();
  await noSideScroll(page);
  await shot(page, "after-my-horses-390");
  await page.getByPlaceholder("Search your horses").fill("Shanghai");
  await expect(page.locator(".cm-horse")).toHaveCount(1);
  await page.getByPlaceholder("Search your horses").fill("");
  await page.getByRole("button", { name: "Grid" }).click();
  await shot(page, "after-my-horses-grid-390");
  const share = page.locator(".cm-horse").nth(1).getByRole("switch", { name: /Share with Supreme Q Racing/ });
  const card = page.locator(".cm-horse").nth(1);
  const next = page.locator(".cm-horse").nth(2);
  const shareBox = await share.boundingBox();
  const cardBox = await card.boundingBox();
  const nextBox = await next.boundingBox();
  expect(shareBox && cardBox && shareBox.y + shareBox.height <= cardBox.y + cardBox.height + 1).toBeTruthy();
  expect(cardBox && nextBox && cardBox.y + cardBox.height <= nextBox.y + 1).toBeTruthy();
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "after-my-horses-1280");
});

test("top screens and extra pages render with seeded data", async ({ page }) => {
  await seed(page);
  const screens: { path: string; ready: string; name: string }[] = [
    { path: "/dashboard", ready: "Overview", name: "dashboard" },
    { path: "/account/preferences", ready: "Preferences", name: "preferences" },
    { path: "/account", ready: "Profile", name: "profile" },
    { path: "/account/security", ready: "Security", name: "security" },
    { path: "/account/notifications", ready: "Notifications", name: "notifications" },
    { path: `/workspace/billing/invoices/${INVOICE}`, ready: "Invoice", name: "invoice-detail" },
    { path: "/stayblz-data", ready: "Entries", name: "entries-results" },
    { path: "/stallions", ready: "Stallions", name: "stallions" },
    { path: `/stallions/${STALLION}`, ready: "Ledger Line", name: "stallion-detail" },
    { path: "/challenge", ready: "Challenge", name: "challenge" },
    { path: "/workspace/billing/charges", ready: "Charges", name: "charges" },
    { path: "/workspace/billing", ready: "Who owes you|Barn office|Do this next", name: "barn-office" },
    { path: "/workspace/billing/bank", ready: "Expenses", name: "expenses" },
    { path: `/community/horses/${HORSE}`, ready: "Shanghai Tariff", name: "horse-profile" },
    { path: "/stables", ready: "My stables", name: "barn-team" },
    { path: "/messages", ready: "Chat", name: "messages" },
  ];
  for (const screen of screens) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(screen.path);
    await page.locator(".sb-startup:not(.is-inline)").waitFor({ state: "detached", timeout: 30_000 }).catch(() => undefined);
    if (screen.path === "/messages") {
      await expect(page.getByRole("button", { name: "New folder" })).toBeVisible({ timeout: 30_000 });
    } else {
      await expect(page.locator("h1, h2").filter({ hasText: new RegExp(screen.ready, "i") }).first()).toBeVisible({ timeout: 30_000 });
    }
    await noSideScroll(page);
    await shot(page, `after-${screen.name}-390`);
    await page.setViewportSize({ width: 1280, height: 900 });
    await shot(page, `after-${screen.name}-1280`);
  }
  await page.goto("/workspace/billing/invoices");
  await page.getByRole("button", { name: "Collections" }).click();
  await expect(page.getByRole("heading", { name: /You're owed/ })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("heading", { name: "Autopilot" }).scrollIntoViewIfNeeded();
  await expect(page.getByText("7 days after")).toBeVisible();
  await expect(page.getByText("+7")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "after-collections-390");
  await page.setViewportSize({ width: 1280, height: 900 });
  await shot(page, "after-collections-1280");
});

test("dark mode keeps the glass look on the main screens", async ({ page }) => {
  await seed(page, "dark");
  for (const path of ["/dashboard", "/account/horses", "/account", "/workspace/billing"]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible({ timeout: 30_000 });
    await shot(page, `after-dark-${path.replace(/\W+/g, "-")}-390`);
  }
});
