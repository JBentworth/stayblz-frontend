import { expect, test, type Page, type Route } from "@playwright/test";
import { mkdir } from "node:fs/promises";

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

type FillMode = "off" | "on" | "consent" | "unregistered" | "miss";

async function install(page: Page, mode: FillMode) {
  const fills: unknown[] = [];
  const consents: unknown[] = [];
  let fillCalls = 0;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => fulfill(route, mode, fills, consents, () => fillCalls, (n) => { fillCalls = n; }));
  return { fills, consents, fillCalls: () => fillCalls };
}

function fulfill(
  route: Route,
  mode: FillMode,
  fills: unknown[],
  consents: unknown[],
  getCalls: () => number,
  setCalls: (n: number) => void,
) {
  const url = new URL(route.request().url());
  const path = url.pathname;
  const method = route.request().method();
  const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
  if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return json({ user, passSeconds: 3600 });
  if (path === "/api/features") return json(mode === "off" ? { catalogLookup: true, catalogAnyHorse: true } : { horseAiFill: true });
  if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
  if (path === "/api/horses/lookup-public" && method === "POST") {
    return json({ matched: false, horseName: "", suggestions: [], profileFields: {}, facts: [], raceHistory: [], suggestedBio: "", referenceLinks: [], sources: [] });
  }
  if (path === "/api/horses/ai-fill" && method === "POST") {
    fills.push(route.request().postDataJSON());
    setCalls(getCalls() + 1);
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
    const nodes = [document.documentElement, document.querySelector(".cm-sheet"), document.querySelector(".haf")].filter((node): node is HTMLElement => node instanceof HTMLElement);
    return Math.max(0, ...nodes.map((node) => node.scrollWidth - node.clientWidth));
  });
}

test("flag off hides AI Fill controls", async ({ page }) => {
  const api = await install(page, "off");
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dialog.getByLabel("Registered name")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /AI Fill/ })).toHaveCount(0);
  await expect(dialog.getByRole("switch", { name: "Not registered yet" })).toHaveCount(0);
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await page.waitForTimeout(600);
  expect(api.fillCalls()).toBe(0);
});

test("registered AI Fill needs horse name and sire, fills the form, and can undo", async ({ page }) => {
  const api = await install(page, "on");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  const fill = dialog.getByRole("button", { name: "AI Fill ($0.10)" });
  await expect(fill).toBeVisible();
  await expect(dialog.getByText("Enter horse name + sire to AI Fill ($0.10).")).toBeVisible();
  await expect(fill).toBeDisabled();
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await expect(fill).toBeDisabled();
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await expect(fill).toBeEnabled();
  await page.waitForTimeout(600);
  expect(api.fillCalls()).toBe(0);
  await dialog.locator("#horse-field-color").fill("Bay");
  await fill.click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect(dialog.locator("#horse-field-dam")).toHaveValue("Cashing In");
  await expect(dialog.locator("#horse-field-color")).toHaveValue("Bay");
  await expect(dialog.getByRole("radio", { name: "Mare" })).toBeChecked();
  await expect(dialog.locator("#horse-field-foaledYear")).toHaveValue("2018");
  await expect(dialog.getByRole("button", { name: "Undo AI fill" })).toBeVisible();
  await expect(dialog.getByText("No results")).toHaveCount(0);
  expect(api.fills[0]).toMatchObject({
    name: "Perfect Practice",
    sire: "One Famous Eagle",
    dam: "",
    unregistered: false,
    returnTo: "/account/horses?edit=new",
  });
  await dialog.getByRole("button", { name: "Undo AI fill" }).click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("");
  await expect(dialog.locator("#horse-field-dam")).toHaveValue("");
  await expect(dialog.locator("#horse-field-color")).toHaveValue("Bay");
  await expect(dialog.getByRole("button", { name: "Undo AI fill" })).toHaveCount(0);
});

test("unregistered AI Fill needs sire and dam and shows an honest partial notice", async ({ page }) => {
  const api = await install(page, "unregistered");
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByRole("switch", { name: "Not registered yet" }).click();
  await expect(dialog.getByRole("switch", { name: "Not registered yet" })).toHaveAttribute("aria-checked", "true");
  await expect(dialog.getByText(/For unregistered horses, AI Fill pulls verified pedigree/)).toBeVisible();
  const fill = dialog.getByRole("button", { name: "AI Fill ($0.10)" });
  await expect(fill).toBeDisabled();
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await expect(fill).toBeDisabled();
  await dialog.locator("#horse-field-dam").fill("Cashing In");
  await expect(fill).toBeEnabled();
  await fill.click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect(dialog.getByText(/could not be verified and can be completed manually/)).toBeVisible();
  await expect(dialog.getByText("No results")).toHaveCount(0);
  expect(api.fills[0]).toMatchObject({
    name: "",
    sire: "One Famous Eagle",
    dam: "Cashing In",
    unregistered: true,
  });
});

test("FEATURE_CONSENT_REQUIRED opens the horse_web_lookup sheet and retries after approval", async ({ page }) => {
  const api = await install(page, "consent");
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await dialog.getByRole("button", { name: "AI Fill ($0.10)" }).click();
  await expect(page.getByText("Stayblz Horse Web Lookup — $0.10 per live web lookup").first()).toBeVisible();
  await expect(page.getByText(/pass-through/i)).toHaveCount(0);
  const approve = page.getByRole("button", { name: "Approve & continue" });
  await expect(approve).toBeDisabled();
  await page.getByRole("checkbox", { name: /I understand this feature costs/ }).click();
  await approve.click();
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("Quarter Horse");
  await expect.poll(() => api.fillCalls()).toBe(2);
  expect(api.consents[0]).toMatchObject({ featureKey: "horse_web_lookup", accepted: true });
});

test("an unmatched AI Fill stays honest and does not claim a fill", async ({ page }) => {
  await install(page, "miss");
  await page.goto("/account/horses?edit=new");
  const dialog = page.getByRole("dialog", { name: "Add a horse" });
  await dialog.getByLabel("Registered name").fill("Perfect Practice");
  await dialog.locator("#horse-field-sire").fill("One Famous Eagle");
  await dialog.getByRole("button", { name: "AI Fill ($0.10)" }).click();
  await expect(dialog.getByText(/could not verify this horse from public records/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Undo AI fill" })).toHaveCount(0);
  await expect(dialog.locator("#horse-field-breed")).toHaveValue("");
  await expect(dialog.getByText("No results")).toHaveCount(0);
});

test("AI Fill fits a 390px phone with 44px tap targets and no sideways overflow", async ({ page }) => {
  await install(page, "on");
  await mkdir(ART, { recursive: true });
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/account/horses?edit=new");
    const dialog = page.getByRole("dialog", { name: "Add a horse" });
    const fill = dialog.getByRole("button", { name: "AI Fill ($0.10)" });
    const toggle = dialog.getByRole("switch", { name: "Not registered yet" });
    await expect(fill).toBeVisible();
    await expect(toggle).toBeVisible();
    const fillBox = await fill.boundingBox();
    const toggleBox = await toggle.boundingBox();
    expect(fillBox?.height ?? 0, `fill height ${width}`).toBeGreaterThanOrEqual(43.5);
    expect(fillBox?.width ?? 0, `fill width ${width}`).toBeGreaterThanOrEqual(43.5);
    expect(toggleBox?.height ?? 0, `toggle height ${width}`).toBeGreaterThanOrEqual(43.5);
    expect(toggleBox?.width ?? 0, `toggle width ${width}`).toBeGreaterThanOrEqual(43.5);
    expect(await overflow(page), `overflow ${width}`).toBeLessThanOrEqual(1);
    await dialog.locator(".haf").scrollIntoViewIfNeeded();
    await dialog.locator(".haf").screenshot({ path: `${ART}/horse-ai-fill-${width}.png` });
  }
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "dark"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account/horses?edit=new");
  const dark = page.getByRole("dialog", { name: "Add a horse" });
  await expect(dark.getByRole("button", { name: "AI Fill ($0.10)" })).toBeVisible();
  await dark.locator(".haf").scrollIntoViewIfNeeded();
  expect(await overflow(page), "overflow dark 390").toBeLessThanOrEqual(1);
  await dark.locator(".haf").screenshot({ path: `${ART}/horse-ai-fill-390-dark.png` });
});
