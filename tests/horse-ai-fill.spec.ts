import { expect, test, type Page, type Route } from "@playwright/test";
import { mkdir } from "node:fs/promises";

test.describe.configure({ timeout: 60_000 });

const ART = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const user = { id: ME, username: "demo", displayName: "Demo Owner", role: "admin" };

const lookupOffer = {
  featureKey: "horse_web_lookup",
  title: "Stayblz Horse Web Lookup",
  description: "Look up one horse on the public web. Stayblz bills each live web lookup. A Stayblz record or a saved lookup is not billed. This is a Stayblz price.",
  priceSummary: "Stayblz Horse Web Lookup — $0.10 per live web lookup",
  priceCents: 10,
  billingUnit: "per_lookup",
  termsVersion: "2026-12-17",
};

const registeredFill = {
  matched: true,
  partial: false,
  profile: {
    name: "Perfect Practice",
    breed: "Quarter Horse",
    sex: "mare",
    foaledYear: 2018,
    color: "Sorrel",
    sire: "One Famous Eagle",
    dam: "Cashing In",
    damSire: "First Down Dash",
    status: null,
    trainer: null,
    location: null,
    stateBred: "TX",
    inFoalTo: null,
    coverDate: null,
    description: null,
  },
  filledFields: ["breed", "sex", "foaledYear", "color", "dam", "damSire", "stateBred"],
  missingFields: ["status", "trainer", "location"],
  sources: ["https://www.example.com/perfect-practice"],
  note: null,
  billing: { billed: true, priceCents: 10, cached: false, complimentary: false },
};

const unregisteredFill = {
  matched: true,
  partial: true,
  profile: {
    name: null,
    breed: "Quarter Horse",
    sex: null,
    foaledYear: null,
    color: null,
    sire: "One Famous Eagle",
    dam: "Cashing In",
    damSire: "First Down Dash",
    status: null,
    trainer: null,
    location: null,
    stateBred: null,
    inFoalTo: null,
    coverDate: null,
    description: null,
  },
  filledFields: ["breed", "damSire"],
  missingFields: ["sex", "foaledYear", "color", "status", "trainer", "location"],
  sources: ["https://www.example.com/unregistered"],
  note: null,
  billing: { billed: true, priceCents: 10, cached: false, complimentary: false },
};

const bundleFill = {
  matched: true,
  partial: false,
  profile: {
    name: "Bundle Doe",
    breed: "Quarter Horse",
    sex: "mare",
    foaledYear: 2014,
    color: "Bay",
    sire: "Hennessy",
    dam: "Bundle Of Roses",
    damSire: "Dash Ta Fame",
    status: "breeding",
    trainer: null,
    location: null,
    stateBred: null,
    inFoalTo: null,
    coverDate: null,
    description: "Bundle Doe is an AQHA mare by Hennessy.",
    registrationNumber: "4847210",
  },
  filledFields: ["breed", "sex", "foaledYear", "color", "dam", "damSire", "status", "description", "registrationNumber"],
  missingFields: ["trainer", "location"],
  sources: ["https://www.example.com/bundle-doe"],
  note: "Sire spelling was corrected to Hennessy.",
  billing: { billed: true, priceCents: 10, cached: false, complimentary: false },
};

const storedFallbackFill = {
  matched: true,
  partial: false,
  code: "matched",
  liveLookupUnavailable: true,
  source: "stayblz_records",
  profile: {
    name: "Bundle Doe",
    breed: "Quarter Horse",
    sex: "mare",
    foaledYear: 2004,
    color: "Sorrel",
    sire: "Hennessy",
    dam: "Oh Whatta Knockout",
    damSire: "Holland Ease",
    status: null,
    trainer: null,
    location: null,
    stateBred: null,
    inFoalTo: null,
    coverDate: null,
    description: null,
    registrationNumber: "4847210",
  },
  filledFields: ["breed", "sex", "foaledYear", "color", "sire", "dam", "damSire", "registrationNumber"],
  missingFields: ["status", "trainer", "location"],
  sources: ["Stayblz records"],
  note: "Live lookup unavailable — showing Stayblz data.",
  providerFailures: [
    { provider: "gemini", reason: "Gemini returned HTTP 402.", code: "provider_payment_required" },
    { provider: "xai", reason: "xAI returned HTTP 402.", code: "provider_payment_required" },
  ],
  billing: { billed: false, priceCents: 10, cached: false, complimentary: true },
};

const liveLookupUnavailableFill = {
  matched: false,
  partial: false,
  transient: true,
  code: "live_lookup_unavailable",
  liveLookupUnavailable: true,
  source: "none",
  profile: {},
  filledFields: [],
  missingFields: [],
  sources: [],
  note: "Live lookup is unavailable. Try again.",
  providerFailures: [
    { provider: "gemini", reason: "Gemini returned HTTP 402.", code: "provider_payment_required" },
    { provider: "xai", reason: "xAI returned HTTP 402.", code: "provider_payment_required" },
  ],
  billing: { billed: false, priceCents: 10, cached: false, complimentary: true },
};

type FillMode = "off" | "on" | "consent" | "unregistered" | "miss" | "slow" | "fail" | "bundle" | "transient" | "regRoot" | "storedFallback" | "liveUnavailable";

async function install(page: Page, mode: FillMode, lookup?: Record<string, unknown>) {
  const fills: unknown[] = [];
  const consents: unknown[] = [];
  const saves: unknown[] = [];
  let fillCalls = 0;
  let lookupCalls = 0;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => fulfill(route, mode, fills, consents, saves, () => fillCalls, (n) => { fillCalls = n; }, () => lookupCalls, (n) => { lookupCalls = n; }, lookup));
  return { fills, consents, saves, fillCalls: () => fillCalls, lookupCalls: () => lookupCalls };
}

async function fulfill(
  route: Route,
  mode: FillMode,
  fills: unknown[],
  consents: unknown[],
  saves: unknown[],
  getCalls: () => number,
  setCalls: (n: number) => void,
  getLookups: () => number,
  setLookups: (n: number) => void,
  lookup?: Record<string, unknown>,
) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  const method = route.request().method();
  const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
  if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return json({ user, passSeconds: 3600 });
  if (path === "/api/features") return json(mode === "off" ? { catalogLookup: true, catalogAnyHorse: true } : { horseAiFill: true });
  if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
  if (path === "/api/horses/lookup-public" && method === "POST") {
    setLookups(getLookups() + 1);
    return json(lookup ?? { matched: false, horseName: "", suggestions: [], profileFields: {}, facts: [], raceHistory: [], suggestedBio: "", referenceLinks: [], sources: [] });
  }
  if (path === "/api/horses/ai-fill" && method === "POST") {
    fills.push(route.request().postDataJSON());
    setCalls(getCalls() + 1);
    if (mode === "slow") await new Promise((resolve) => setTimeout(resolve, 700));
    if (mode === "fail") return json({ error: "AI Fill could not finish. Try again." }, 503);
    if (mode === "consent" && getCalls() === 1) {
      return json({
        error: "Approve Stayblz Horse Web Lookup before a live web horse lookup.",
        code: "FEATURE_CONSENT_REQUIRED",
        featureKey: "horse_web_lookup",
        title: lookupOffer.title,
        description: lookupOffer.description,
        priceSummary: lookupOffer.priceSummary,
        priceCents: 10,
        billingUnit: "per_lookup",
        termsVersion: lookupOffer.termsVersion,
      }, 402);
    }
    if (mode === "miss") {
      return json({ matched: false, partial: false, profile: {}, filledFields: [], missingFields: [], sources: [], note: null, billing: { billed: true, priceCents: 10, cached: false, complimentary: false } });
    }
    if (mode === "transient") {
      return json({ matched: false, partial: false, transient: true, profile: {}, filledFields: [], missingFields: [], sources: [], note: "AI Fill could not finish. Try again.", billing: { billed: false, priceCents: 10, cached: false, complimentary: true } });
    }
    if (mode === "bundle") return json(bundleFill);
    if (mode === "storedFallback") return json(storedFallbackFill);
    if (mode === "liveUnavailable") return json(liveLookupUnavailableFill);
    if (mode === "regRoot") {
      return json({
        ...bundleFill,
        profile: { ...bundleFill.profile, registrationNumber: null },
        registration_number: 4847210,
      });
    }
    return json(mode === "unregistered" ? unregisteredFill : registeredFill);
  }
  if (path === "/api/workspace/billing/feature-consents" && method === "GET") {
    return json({ hasPaymentMethod: true, features: [{ ...lookupOffer, approved: false, acceptedAt: null, acceptedByUserId: null }] });
  }
  if (path === "/api/workspace/billing/feature-consents" && method === "POST") {
    consents.push(route.request().postDataJSON());
    return json({ id: "consent-1", ...(route.request().postDataJSON() as object), priceSummary: lookupOffer.priceSummary }, 201);
  }
  if (path === "/api/billing/overview") {
    return json({
      settings: { mode: "test", enforcePaywalls: false },
      provider: { name: "test", live: false },
      profile: null,
      methods: [{ id: "m1", type: "card", brand: "visa", last4: "4242", expMonth: 12, expYear: 2030, bankName: "", holderName: "Demo", test: true }],
      subscriptions: [],
      features: [],
      trialUsed: [],
      bills: [],
      autopay: [],
      billers: [],
      catalog: [],
    });
  }
  if (path === "/api/community/horses" && method === "POST") {
    const body = route.request().postDataJSON();
    saves.push(body);
    return json({
      horse: {
        id: "22222222-2222-4222-8222-222222222222",
        ownerId: ME,
        ...(body as object),
        images: [],
        records: [],
        stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
      },
      shared: false,
    }, 201);
  }
  if (path === "/api/community/me") {
    return json({ settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true }, person: { id: ME, name: "Demo Owner", headline: "", me: true, horses: 0, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true } });
  }
  if (path === `/api/community/people/${ME}/horses`) return json({ horses: [], restricted: false });
  if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
  if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
  if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
  return json({});
}

async function overflow(page: Page) {
  return page.evaluate(() => {
    const nodes = [document.documentElement, document.querySelector(".cm-sheet"), document.querySelector(".cm-ed-head"), document.querySelector(".haf-pop")].filter((node): node is HTMLElement => node instanceof HTMLElement);
    return Math.max(0, ...nodes.map((node) => node.scrollWidth - node.clientWidth));
  });
}

function headerFill(page: Page) {
  return page.getByRole("dialog", { name: "Add a horse" }).getByRole("button", { name: /^AI Fill/ });
}

async function openAddHorse(page: Page) {
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog.locator("#horse-field-name")).toBeVisible({ timeout: 30_000 });
  return dialog;
}

async function fieldsUncovered(page: Page, ids: string[]) {
  return page.evaluate((fieldIds) => {
    return fieldIds.every((id) => {
      const node = document.getElementById(id);
      if (!(node instanceof HTMLElement)) return false;
      node.scrollIntoView({ block: "center", inline: "nearest" });
      const box = node.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) return false;
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + Math.min(box.height / 2, 18));
      return Boolean(hit && (hit === node || node.contains(hit)));
    });
  }, ids);
}

async function expectNoPopoverOverlap(page: Page, label: string) {
  const ids = ["horse-field-name", "horse-field-registrationNumber", "horse-field-breed", "horse-field-foaledYear"];
  expect(await fieldsUncovered(page, ids), `${label}: AI Fill does not cover identity fields`).toBe(true);
}

test("flag off hides AI Fill controls", async ({ page }) => {
  const api = await install(page, "off");
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog.getByLabel("Registered name")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /AI Fill/ })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Not registered yet" })).toHaveCount(0);
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await page.waitForTimeout(600);
  expect(api.fillCalls()).toBe(0);
});

async function typeKeepingFocus(page: Page, selector: string, text: string) {
  const field = page.locator(selector);
  await field.click();
  await expect(field).toBeFocused();
  for (const character of text) {
    await page.keyboard.type(character);
    await expect(field, `focus stayed on ${selector} after typing ${character}`).toBeFocused();
  }
  await expect(field).toHaveValue(text);
}

test("typing horse details keeps focus in the main form and the guided AI Fill sheet", async ({ page }) => {
  await install(page, "on");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog.getByLabel("Registered name")).toBeVisible();

  await typeKeepingFocus(page, "#horse-field-name", "Midnight Ledger");
  await typeKeepingFocus(page, "#horse-field-sire", "Tapit");
  await typeKeepingFocus(page, "#horse-field-dam", "Leslie's Lady");
  await typeKeepingFocus(page, "#horse-field-breed", "Thoroughbred");
  await typeKeepingFocus(page, "#horse-field-color", "Bay");
  await expect(dialog.getByLabel("Registered name")).toHaveValue("Midnight Ledger");
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("Tapit");
  await expect(dialog.locator("#horse-field-dam")).toHaveValue("Leslie's Lady");

  await dialog.getByLabel("Registered name").fill("");
  await dialog.locator("#horse-field-sire").fill("");
  await dialog.locator("#horse-field-dam").fill("");
  await headerFill(page).click();
  const pop = page.locator("#haf-pop");
  await expect(pop).toBeVisible();
  await typeKeepingFocus(page, "#haf-field-name", "Midnight Ledger");
  await expect(dialog.getByLabel("Registered name")).toHaveValue("Midnight Ledger");
  await expect(pop.locator("#haf-field-sire")).toBeVisible();
  await typeKeepingFocus(page, "#haf-field-sire", "Tapit");
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("Tapit");
  await expect(pop.locator("#haf-field-name")).toHaveValue("Midnight Ledger");
  await expect(pop.locator("#haf-field-sire")).toHaveValue("Tapit");
  await expect(pop.getByRole("button", { name: "AI Fill", exact: true })).toBeEnabled();

  await pop.locator("#haf-field-name").fill("");
  await pop.locator("#haf-field-sire").fill("");
  await pop.getByRole("switch", { name: "Not registered yet" }).click();
  await typeKeepingFocus(page, "#haf-field-sire", "Tapit");
  await expect(pop.locator("#haf-field-dam")).toBeVisible();
  await typeKeepingFocus(page, "#haf-field-dam", "Leslie's Lady");
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("Tapit");
  await expect(dialog.locator("#horse-field-dam")).toHaveValue("Leslie's Lady");
  await expect(pop.locator("#haf-field-sire")).toHaveValue("Tapit");
  await expect(pop.locator("#haf-field-dam")).toHaveValue("Leslie's Lady");
});

test("header AI Fill is visible immediately and guides missing required fields", async ({ page }) => {
  const api = await install(page, "on");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  const header = headerFill(page);
  await expect(header).toBeVisible();
  await expect(dialog.getByText("$0.10")).toHaveCount(0);
  await expect(dialog.locator(".haf")).toHaveCount(0);
  await header.click();
  const pop = page.locator("#haf-pop");
  await expect(pop).toBeVisible();
  await expect(pop.getByText("Add Horse name to run AI Fill.")).toBeVisible();
  await expect(pop.getByText("$0.10")).toHaveCount(0);
  await expect(pop.getByRole("button", { name: "AI Fill", exact: true })).toBeDisabled();
  await pop.locator("#haf-field-name").fill("Perfect Practice");
  await expect(dialog.getByLabel("Registered name")).toHaveValue("Perfect Practice");
  await expect(pop.getByRole("button", { name: "AI Fill", exact: true })).toBeEnabled();
  await pop.locator("#haf-field-sire").fill("One Famous Eagle");
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("One Famous Eagle");
  expect(api.fillCalls()).toBe(0);
  await expect(dialog.getByRole("button", { name: /Save & add photos/ })).toBeEnabled();
});

test("registered AI Fill needs horse name and sire, fills the form, and can undo", async ({ page }) => {
  const api = await install(page, "on");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await page.waitForTimeout(600);
  expect(api.fillCalls()).toBe(0);
  await dialog.locator("#horse-field-color").fill("Bay");
  await headerFill(page).click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect(dialog.locator("#horse-field-dam")).toHaveValue("Cashing In");
  await expect(dialog.locator("#horse-field-color")).toHaveValue("Bay");
  await expect(dialog.getByRole("radio", { name: "Mare" })).toBeChecked();
  await expect(dialog.locator("#horse-field-foaledYear")).toHaveValue("2018");
  await expect(page.getByRole("button", { name: "Undo AI fill" })).toBeVisible();
  await expect(page.locator("#haf-pop")).toHaveCount(0);
  await expect(dialog.getByText("No results")).toHaveCount(0);
  expect(api.fills[0]).toMatchObject({
    name: "Perfect Practice",
    sire: "One Famous Eagle",
    unregistered: false,
    returnTo: "/account/horses?edit=new",
  });
  await page.getByRole("button", { name: "Undo AI fill" }).click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("");
  await expect(dialog.locator("#horse-field-dam")).toHaveValue("");
  await expect(dialog.locator("#horse-field-color")).toHaveValue("Bay");
  await expect(page.getByRole("button", { name: "Undo AI fill" })).toHaveCount(0);
});

test("unregistered AI Fill needs sire and dam and shows an honest partial notice", async ({ page }) => {
  const api = await install(page, "unregistered");
  await openAddHorse(page);
  await headerFill(page).click();
  const pop = page.locator("#haf-pop");
  await pop.getByRole("switch", { name: "Not registered yet" }).click();
  await expect(pop.getByRole("switch", { name: "Not registered yet" })).toHaveAttribute("aria-checked", "true");
  await expect(pop.getByText(/For unregistered horses, AI Fill pulls verified pedigree/)).toBeVisible();
  const fill = pop.getByRole("button", { name: "AI Fill", exact: true });
  await expect(fill).toBeDisabled();
  await pop.locator("#haf-field-sire").fill("One Famous Eagle");
  await expect(fill).toBeDisabled();
  await pop.locator("#haf-field-dam").fill("Cashing In");
  await expect(fill).toBeEnabled();
  await fill.click();
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect(page.locator(".haf-compact").getByText(/could not be verified and can be completed manually/)).toBeVisible();
  await expect(page.locator("#haf-pop")).toHaveCount(0);
  await expect(dialog.getByText("No results")).toHaveCount(0);
  expect(api.fills[0]).toMatchObject({
    name: "",
    sire: "One Famous Eagle",
    dam: "Cashing In",
    unregistered: true,
  });
});

test("FEATURE_CONSENT_REQUIRED opens the horse_web_lookup sheet above the editor and retries after approval", async ({ page }) => {
  const api = await install(page, "consent");
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await headerFill(page).click();
  await expect(page.locator("#haf-pop").getByText("$0.10")).toHaveCount(0);
  const price = page.getByText("Stayblz Horse Web Lookup — $0.10 per live web lookup").first();
  await expect(price).toBeVisible();
  await expect(page.getByText(/pass-through/i)).toHaveCount(0);
  const approve = page.getByRole("button", { name: "Approve & continue" });
  await expect(approve).toBeVisible();
  const onTop = await approve.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return Boolean(hit && (hit === node || node.contains(hit)));
  });
  expect(onTop).toBe(true);
  await expect(approve).toBeDisabled();
  await page.getByRole("checkbox", { name: /I understand this feature costs/ }).click();
  await approve.click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect.poll(() => api.fillCalls()).toBe(2);
  expect(api.consents[0]).toMatchObject({ featureKey: "horse_web_lookup", accepted: true });
});

test("an unmatched AI Fill stays honest and does not claim a fill", async ({ page }) => {
  await install(page, "miss");
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await headerFill(page).click();
  await expect(page.getByText(/could not verify this horse from public records/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo AI fill" })).toHaveCount(0);
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("");
  await expect(dialog.getByText("No results")).toHaveCount(0);
});

test("loading stays single, then a failed lookup resets and shows an honest error", async ({ page }) => {
  await install(page, "slow");
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await headerFill(page).click();
  await expect(page.getByText("Looking up verified horse details…")).toHaveCount(1);
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect(page.getByText("Looking up verified horse details…")).toHaveCount(0);

  await install(page, "fail");
  await openAddHorse(page);
  const again = page.getByRole("dialog", { name: "Add a horse" });
  await again.getByLabel("Registered name").fill("Perfect Practice");
  await again.locator("#horse-field-sire").fill("One Famous Eagle");
  await headerFill(page).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("Looking up verified horse details…")).toHaveCount(0);
  await expect(page.locator("#haf-pop").getByRole("button", { name: "AI Fill", exact: true })).toBeEnabled();
});

test("Bundle Doe with a close sire spelling applies Hennessy, registration, and clears the empty lookup banner", async ({ page }) => {
  const api = await install(page, "bundle");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Bundle Doe");
  await expect(dialog.getByText("No public records found yet")).toBeVisible();
  await dialog.locator("#horse-field-sire").fill("Hennesey");
  await headerFill(page).click();
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("Hennessy");
  await expect(dialog.getByLabel("Registration Number")).toHaveValue("4847210");
  await expect(dialog.getByText("No public records found yet")).toHaveCount(0);
  await expect(page.locator("#haf-pop")).toHaveCount(0);
  await expect(page.getByText('Updated sire spelling to "Hennessy"')).toBeVisible();
  await expect(dialog.locator("#horse-field-color")).toBeVisible();
  await expect(dialog.locator("#horse-field-foaledYear")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Breeding" })).toBeVisible();
  await expect(dialog.locator("#horse-field-color")).toHaveValue("Bay");
  await expect(dialog.locator("#horse-field-foaledYear")).toHaveValue("2014");
  const colorBox = await dialog.locator("#horse-field-color").boundingBox();
  const yearBox = await dialog.locator("#horse-field-foaledYear").boundingBox();
  const statusBox = await dialog.getByRole("radio", { name: "Breeding" }).boundingBox();
  expect(colorBox, "Colour field is on screen").toBeTruthy();
  expect(yearBox, "Year foaled field is on screen").toBeTruthy();
  expect(statusBox, "Status field is on screen").toBeTruthy();
  expect(await fieldsUncovered(page, ["horse-field-color", "horse-field-foaledYear"]), "AI Fill popover does not cover Colour or Year").toBe(true);
  expect(api.fills[0]).toMatchObject({ name: "Bundle Doe", sire: "Hennesey", unregistered: false });
});

test("Registered name stays a single-line field at 390px", async ({ page }) => {
  await install(page, "on");
  await page.setViewportSize({ width: 390, height: 844 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  const name = dialog.locator("#horse-field-name");
  const breed = dialog.locator("#horse-field-breed");
  await expect(name).toBeVisible();
  await expect(breed).toBeVisible();
  const nameBox = await name.boundingBox();
  const breedBox = await breed.boundingBox();
  expect(nameBox?.height ?? 0, "registered name height").toBeGreaterThanOrEqual(40);
  expect(nameBox?.height ?? 0, "registered name is not unusually tall").toBeLessThanOrEqual(56);
  const heightDiff = Math.abs((nameBox?.height ?? 0) - (breedBox?.height ?? 0));
  expect(Math.round(heightDiff * 100) / 100, "registered name matches other inputs").toBeLessThanOrEqual(4);
});

test("AI Fill fits a 390px phone with 44px tap targets and no sideways overflow", async ({ page }) => {
  test.setTimeout(90_000);
  await install(page, "on");
  await mkdir(ART, { recursive: true });
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await openAddHorse(page);
    const dialog = page.getByRole("dialog", { name: "Add a horse" });
    const header = headerFill(page);
    await expect(header).toBeVisible();
    await expect(header.locator(".stayblz-ai-icon")).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Add a horse" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
    await dialog.evaluate(async (node) => {
      await Promise.all(node.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
    });
    const headerBox = await header.boundingBox();
    const closeBox = await dialog.getByRole("button", { name: "Close" }).boundingBox();
    const titleBox = await dialog.getByRole("heading", { name: "Add a horse" }).boundingBox();
    expect(headerBox?.height ?? 0, `header fill height ${width}`).toBeGreaterThanOrEqual(43.5);
    expect(headerBox?.width ?? 0, `header fill width ${width}`).toBeGreaterThanOrEqual(43.5);
    expect((headerBox?.x ?? 0) + (headerBox?.width ?? 0), `header fill before close ${width}`).toBeLessThanOrEqual((closeBox?.x ?? 0) + 1);
    expect((titleBox?.x ?? 0) + (titleBox?.width ?? 0), `title before AI Fill ${width}`).toBeLessThanOrEqual((headerBox?.x ?? 0) + 1);
    expect(await overflow(page), `overflow ${width}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/horse-ai-fill-header-${width}.png` });
    await header.click();
    const pop = page.locator("#haf-pop");
    const toggle = pop.getByRole("switch", { name: "Not registered yet" });
    await expect(pop).toBeVisible();
    await expect(toggle).toBeVisible();
    const toggleBox = await toggle.boundingBox();
    expect(toggleBox?.height ?? 0, `toggle height ${width}`).toBeGreaterThanOrEqual(43.5);
    expect(toggleBox?.width ?? 0, `toggle width ${width}`).toBeGreaterThanOrEqual(43.5);
    expect(await overflow(page), `popover overflow ${width}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${ART}/horse-ai-fill-${width}.png` });
  }
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "dark"));
  await page.setViewportSize({ width: 390, height: 844 });
  await openAddHorse(page);
  const dark = page.getByRole("dialog", { name: "Add a horse" });
  await expect(headerFill(page)).toBeVisible();
  await expect(headerFill(page).locator(".stayblz-ai-icon")).toBeVisible();
  expect(await overflow(page), "overflow dark 390").toBeLessThanOrEqual(1);
  await page.screenshot({ path: `${ART}/horse-ai-fill-header-390-dark.png` });
  await headerFill(page).click();
  expect(await overflow(page), "overflow dark 390 sheet").toBeLessThanOrEqual(1);
  await dark.screenshot({ path: `${ART}/horse-ai-fill-390-dark.png` });

  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  await expect(headerFill(page)).toBeVisible();
  await expect(headerFill(page).locator(".stayblz-ai-icon")).toBeVisible();
  expect(await overflow(page), "overflow dark 1280").toBeLessThanOrEqual(1);
  await page.screenshot({ path: `${ART}/horse-ai-fill-header-1280-dark.png` });
});

test("canonical sire, registration number on save, and banner clearing stay in place", async ({ page }) => {
  const api = await install(page, "bundle");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Bundle Doe");
  await expect(dialog.getByText("No public records found yet")).toBeVisible();
  await dialog.locator("#horse-field-sire").fill("Hennesey");
  await headerFill(page).click();
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("Hennessy");
  await expect(dialog.getByLabel("Registration Number")).toHaveValue("4847210");
  await expect(dialog.getByText("No public records found yet")).toHaveCount(0);
  await expect(page.getByText('Updated sire spelling to "Hennessy"')).toBeVisible();
  await dialog.getByRole("button", { name: /Save & add photos/ }).click();
  await expect.poll(() => api.saves.length).toBe(1);
  expect(api.saves[0]).toMatchObject({ name: "Bundle Doe", sire: "Hennessy", registrationNumber: "4847210" });
});

test("transient AI Fill shows a retryable message and hides the empty-results banner", async ({ page }) => {
  await install(page, "transient");
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Bundle Doe");
  await dialog.locator("#horse-field-sire").fill("Hennesey");
  await headerFill(page).click();
  await expect(page.getByRole("alert")).toContainText(/could not finish|Try again/i);
  await expect(page.locator("#haf-pop").getByRole("button", { name: "AI Fill", exact: true })).toBeEnabled();
  await expect(dialog.getByText("No public records found yet")).toHaveCount(0);
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("Hennesey");
  await expect(dialog.getByLabel("Registration Number")).toHaveValue("");
});

for (const viewport of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`AI Fill panel never covers fields on ${viewport.name} before, during, after success, or after failure`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    await install(page, "on");
    await openAddHorse(page);
    await headerFill(page).click();
    await expect(page.locator("#haf-pop")).toBeVisible();
    await expectNoPopoverOverlap(page, `${viewport.name} before fill`);

    await install(page, "slow");
    await openAddHorse(page);
    const slow = page.getByRole("dialog", { name: "Add a horse" });
    await slow.getByLabel("Registered name").fill("Perfect Practice");
    await slow.locator("#horse-field-sire").fill("One Famous Eagle");
    await headerFill(page).click();
    await expect(page.getByText("Looking up verified horse details…")).toBeVisible();
    await expectNoPopoverOverlap(page, `${viewport.name} during fill`);
    await expect(slow.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
    await expect(page.locator("#haf-pop")).toHaveCount(0);
    await expectNoPopoverOverlap(page, `${viewport.name} after success`);

    await install(page, "transient");
    await openAddHorse(page);
    const failed = page.getByRole("dialog", { name: "Add a horse" });
    await failed.getByLabel("Registered name").fill("Bundle Doe");
    await failed.locator("#horse-field-sire").fill("Hennesey");
    await headerFill(page).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.locator("#haf-pop")).toBeVisible();
    await expectNoPopoverOverlap(page, `${viewport.name} after failure`);
  });
}

test("Discard unsaved changes stays above the Add Horse form and is clickable", async ({ page }) => {
  await install(page, "on");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Bundle Doe");
  await dialog.getByRole("button", { name: "Close" }).click();
  const discard = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  await expect(discard).toBeVisible();
  const discardBtn = discard.getByRole("button", { name: "Discard" });
  const keepBtn = discard.getByRole("button", { name: "Keep editing" });
  await expect(discardBtn).toBeVisible();
  await expect(keepBtn).toBeVisible();
  for (const button of [discardBtn, keepBtn]) {
    const onTop = await button.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return Boolean(hit && (hit === node || node.contains(hit)));
    });
    expect(onTop).toBe(true);
  }
  await keepBtn.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(discard).toBeVisible();
  await discardBtn.click();
  await expect(page.getByRole("dialog", { name: "Add a horse" })).toHaveCount(0);
});

test("Add Horse section tabs stay on one row at 390px", async ({ page }) => {
  await install(page, "on");
  await page.setViewportSize({ width: 390, height: 844 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  const steps = dialog.locator(".cm-step");
  await expect(steps).toHaveCount(4);
  const boxes = await steps.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top));
  const top = boxes[0] ?? 0;
  expect(boxes.every((value) => Math.abs(value - top) <= 2), "section tabs stay on one row").toBe(true);
});

test("/account/horses renders without React error #310", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.alerts.firstSeenAt", String(Date.now() - 3 * 24 * 60 * 60 * 1000));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return json({ user, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ horseAiFill: true, alertSettings: true, nominationsCalendar: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/community/me") {
      return json({ settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true }, person: { id: ME, name: "Demo Owner", headline: "", me: true, horses: 0, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true } });
    }
    if (path === `/api/community/people/${ME}/horses`) return json({ horses: [], restricted: false });
    if (path === "/api/community/horse-invites") return json({ invites: [] });
    if (path === "/api/horse-handoffs") return json({ handoffs: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    if (path.startsWith("/api/nominations")) return json({ items: [], deadlines: [] });
    return json({});
  });
  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "My horses" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Add a horse" }).first()).toBeVisible();
  await page.waitForTimeout(800);
  expect(errors.filter((line) => /#310|Rendered more hooks/i.test(line)), errors.join("\n")).toEqual([]);
  await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
});

async function fieldClearOfFooter(page: Page, fieldId: string) {
  return page.evaluate((id) => {
    const field = document.getElementById(id);
    const foot = document.querySelector(".cm-editor .cm-sheet-foot");
    const body = document.querySelector(".cm-editor .cm-sheet-body");
    if (!(field instanceof HTMLElement) || !(foot instanceof HTMLElement) || !(body instanceof HTMLElement)) return false;
    field.scrollIntoView({ block: "center", inline: "nearest" });
    const fieldBox = field.getBoundingClientRect();
    const footBox = foot.getBoundingClientRect();
    return fieldBox.bottom <= footBox.top + 1 && fieldBox.top >= body.getBoundingClientRect().top - 1;
  }, fieldId);
}

for (const viewport of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`Save footer does not hide Add Horse fields on ${viewport.name}`, async ({ page }) => {
    await install(page, "on");
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await openAddHorse(page);
    const dialog = page.getByRole("dialog", { name: "Add a horse" });
    await expect(dialog.getByRole("button", { name: /Save & add photos/ })).toBeVisible();
    expect(await fieldClearOfFooter(page, "horse-field-name"), `${viewport.name} registered name`).toBe(true);
    expect(await fieldClearOfFooter(page, "horse-field-registrationNumber"), `${viewport.name} registration`).toBe(true);
    expect(await fieldClearOfFooter(page, "horse-field-sex"), `${viewport.name} sex`).toBe(true);
    await dialog.locator(".cm-sheet-body").evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    expect(await fieldClearOfFooter(page, "horse-field-name"), `${viewport.name} registered name after scroll`).toBe(true);
    expect(await fieldClearOfFooter(page, "horse-field-description"), `${viewport.name} about after scroll`).toBe(true);
    await dialog.locator(".cm-sheet-body").evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    const lastClear = await page.evaluate(() => {
      const foot = document.querySelector(".cm-editor .cm-sheet-foot");
      const last = document.querySelector(".cm-editor .cm-ed-share") ?? document.querySelector(".cm-editor .cm-vis");
      if (!(foot instanceof HTMLElement) || !(last instanceof HTMLElement)) return false;
      return last.getBoundingClientRect().bottom <= foot.getBoundingClientRect().top + 1;
    });
    expect(lastClear, `${viewport.name} last details sit above the save footer`).toBe(true);
    await mkdir(ART, { recursive: true });
    await page.screenshot({ path: `${ART}/horse-add-footer-${viewport.width}.png` });
  });
}

test("phone Add Horse waits for AI Fill before public lookup", async ({ page }) => {
  const api = await install(page, "on");
  await page.setViewportSize({ width: 390, height: 844 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await dialog.getByLabel("Registered name").blur();
  await page.waitForTimeout(800);
  expect(api.lookupCalls()).toBe(0);
  await expect(dialog.getByText("No public records found yet")).toHaveCount(0);
  await expect(dialog.getByText("Looking up public records…")).toHaveCount(0);
  await headerFill(page).click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect.poll(() => api.lookupCalls()).toBeGreaterThan(0);
});

test("AI Fill fills Registration Number from a root registration_number", async ({ page }) => {
  await install(page, "regRoot");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Bundle Doe");
  await dialog.locator("#horse-field-sire").fill("Hennesey");
  await headerFill(page).click();
  await expect(dialog.getByLabel("Registration Number")).toHaveValue("4847210");
});

for (const viewport of [
  { name: "desktop", width: 1280, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`stored-records fallback fills Bundle Doe and shows the live lookup notice on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await install(page, "storedFallback");
    await openAddHorse(page);
    const dialog = page.getByRole("dialog", { name: "Add a horse" });
    await dialog.getByLabel("Registered name").fill("Bundle Doe");
    await dialog.locator("#horse-field-sire").fill("Hennesey");
    await headerFill(page).click();
    await expect(dialog.locator("#horse-field-sire")).toHaveValue("Hennessy");
    await expect(dialog.getByLabel("Registration Number")).toHaveValue("4847210");
    await expect(dialog.locator("#horse-field-foaledYear")).toHaveValue("2004");
    await expect(dialog.locator("#horse-field-color")).toHaveValue("Sorrel");
    await expect(dialog.getByRole("radio", { name: "Mare" })).toBeChecked();
    await expect(dialog.locator("#horse-field-dam")).toHaveValue("Oh Whatta Knockout");
    await expect(dialog.getByLabel("Dam Sire")).toHaveValue("Holland Ease");
    const fallbackNotice = page.getByText("Live lookup unavailable — filled from Stayblz records");
    await expect(fallbackNotice).toBeVisible();
    await expect(fallbackNotice).toBeInViewport();
    await expect(page.getByText(/could not finish/i)).toHaveCount(0);
    await expect(dialog.getByText("No public records found yet")).toHaveCount(0);
  });

  test(`live lookup unavailable with no records asks for manual entry on ${viewport.name}`, async ({ page }) => {
    const api = await install(page, "liveUnavailable");
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await openAddHorse(page);
    const dialog = page.getByRole("dialog", { name: "Add a horse" });
    await dialog.getByLabel("Registered name").fill("No Stored Payment Horse");
    await dialog.locator("#horse-field-sire").fill("Unknown Sire");
    await headerFill(page).click();
    await expect(page.getByRole("alert")).toHaveText(
      "Live lookup is temporarily unavailable. Enter details manually or try again later.",
    );
    const tryAgain = page.getByRole("button", { name: "Try again" });
    await expect(tryAgain).toBeVisible();
    await expect(tryAgain).toBeInViewport();
    await expect(page.getByText(/could not finish/i)).toHaveCount(0);
    await expect(dialog.getByText("No public records found yet")).toHaveCount(0);
    await expect(dialog.locator("#horse-field-sire")).toHaveValue("Unknown Sire");
    await expect(dialog.getByLabel("Registration Number")).toHaveValue("");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect.poll(() => api.fillCalls()).toBe(2);
  });

  test(`a normal AI Fill match shows no live lookup notice on ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await install(page, "on");
    await openAddHorse(page);
    const dialog = page.getByRole("dialog", { name: "Add a horse" });
    await dialog.getByLabel("Registered name").fill("Perfect Practice");
    await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
    await headerFill(page).click();
    await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
    await expect(page.getByText("Live lookup unavailable")).toHaveCount(0);
    await expect(page.getByText("Live lookup is temporarily unavailable")).toHaveCount(0);
  });
}

test("name-only AI Fill fires and fills the registration number", async ({ page }) => {
  const api = await install(page, "bundle");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Bundle Doe");
  await headerFill(page).click();
  await expect(dialog.locator("#horse-field-sire")).toHaveValue("Hennessy");
  await expect(dialog.getByLabel("Registration Number")).toHaveValue("4847210");
  await expect(page.getByText(/Registration Number could not be verified/)).toHaveCount(0);
  expect(api.fills[0]).toMatchObject({ name: "Bundle Doe", unregistered: false });
  expect(api.fills[0]).not.toHaveProperty("sire");
  expect(api.fills[0]).not.toHaveProperty("dam");
});

test("a null registration number can still say Registration Number could not be verified", async ({ page }) => {
  await install(page, "on");
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await headerFill(page).click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect(dialog.getByLabel("Registration Number")).toHaveValue("");
  await expect(page.getByText(/Registration Number could not be verified/)).toBeVisible();
});

test("public lookup fills Registration Number when the lookup returns one", async ({ page }) => {
  await install(page, "miss", {
    matched: true,
    horseName: "Bundle Doe",
    registrationNumber: "4847210",
    profileFields: { breed: "Quarter Horse", sire: "Hennessy" },
    facts: [],
    raceHistory: [],
    suggestedBio: "",
    referenceLinks: [],
    sources: [],
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openAddHorse(page);
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Bundle Doe");
  await expect(dialog.getByLabel("Registration Number")).toHaveValue("4847210");
});
