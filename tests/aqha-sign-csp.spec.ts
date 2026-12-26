import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";
const STRICT_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';";

const horse = {
  id: QH,
  ownerId: ME,
  name: "Jes Golden",
  breed: "Quarter Horse",
  sex: "filly",
  color: "Black",
  foaledYear: 2025,
  sire: "Golden Boi",
  dam: "Jess Mas",
  status: "breeding",
  trainer: "",
  location: "Kentucky",
  description: "",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  owned: false,
  registryDocumented: false,
  registrationNumber: "123456",
  ownershipStatus: "unverified",
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
};

const form = {
  key: "aqha_registration_application",
  title: "REGISTRATION APPLICATION",
  category: "registration",
  whoSigns: "The recorded owner signs.",
  notarizationRequired: false,
  submission: {
    methods: [{ type: "mail", address: "AQHA, P.O. Box 200, Amarillo, TX 79168" }],
    methodTypes: ["mail", "email"],
    mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168",
    mailUsps: "AQHA, P.O. Box 200, Amarillo, TX 79168",
    mailOvernight: "American Quarter Horse Association, 1600 Quarter Horse Dr., Amarillo, TX 79104",
    email: "registration@aqha.org",
    maxAttachmentBytes: 10485760,
  },
  fees: [],
  feeNote: null,
  rush: { amountUsd: 100, label: "$100 rush" },
  prefill: { total: 4, filled: 4, missing: [] },
  filing: { status: "draft" },
  signaturesRequired: 1,
};

async function oneSpotPdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText("REGISTRATION APPLICATION", { x: 48, y: 748, size: 16, font: bold });
  page.drawText("Horse   Jes Golden", { x: 48, y: 700, size: 11, font });
  page.drawLine({ start: { x: 48, y: 500 }, end: { x: 540, y: 500 }, thickness: 0.8 });
  const field = pdf.getForm().createTextField("SIGNATURE of owner of Dam at time of foaling");
  field.addToPage(page, { x: 48, y: 500, width: 492, height: 20, borderWidth: 0 });
  pdf.getForm().updateFieldAppearances(font);
  return Buffer.from(await pdf.save());
}

async function applyStrictCsp(page: Page) {
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    const headers = { ...response.headers(), "content-security-policy": STRICT_CSP };
    await route.fulfill({ response, headers });
  });
}

async function mockRegistry(page: Page, pdf: Buffer) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true, aiMarkings: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "registration", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.endsWith("/markings") && route.request().method() === "GET") return route.fulfill({ json: { status: null, markings: null, svg: null } });
    if (path.endsWith("/prefill")) return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    if (path === "/api/registry-documents/signature") return route.fulfill({ json: { signature: null } });
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (route.request().method() === "GET" && (path === "/api/ai/status" || path === "/api/claim-game/status")) {
      return route.fulfill({ json: { available: false, complimentary: false, hasAccess: false } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

async function openSignStep(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${QH}`);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("0 of 1 signed")).toBeVisible({ timeout: 20_000 });
}

async function watchCsp(page: Page) {
  const violations: string[] = [];
  const dataFetches: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (/Content Security Policy|connect-src/i.test(text)) violations.push(text);
  });
  await page.addInitScript(() => {
    const hits: string[] = [];
    (window as unknown as { __cspHits: string[]; __dataFetches: string[] }).__cspHits = hits;
    (window as unknown as { __dataFetches: string[] }).__dataFetches = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      hits.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
    const original = window.fetch.bind(window);
    window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith("data:")) (window as unknown as { __dataFetches: string[] }).__dataFetches.push(url);
      return original(input, init);
    }) as typeof fetch;
  });
  return { violations, dataFetches };
}

async function signedPdfFromDownload(page: Page) {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Print or download the signed PDF" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  const { readFileSync } = await import("node:fs");
  return readFileSync(path!);
}

test("typed Sign all my spots succeeds under strict connect-src CSP", async ({ page }) => {
  test.setTimeout(90_000);
  const pdf = await oneSpotPdf();
  expect(STRICT_CSP).toContain("connect-src 'self'");
  expect(STRICT_CSP).not.toMatch(/connect-src[^;]*data:/);
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_registration_application`, JSON.stringify({
      index: 7, speed: "regular", payment: "hand", answers: {}, proposedNames: ["Jes Golden", "", ""], owners: [{ name: "Jason" }], ir: false,
    }));
  }, QH);
  const watch = await watchCsp(page);
  await applyStrictCsp(page);
  await mockRegistry(page, pdf);
  await openSignStep(page);
  await page.getByLabel("Type my name").fill("Jason");
  await page.getByRole("button", { name: "Sign all my spots" }).click();
  await expect(page.getByText("1 of 1 signed")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Print to mail or email AQHA" })).toBeVisible();
  const signed = await signedPdfFromDownload(page);
  expect(signed.subarray(0, 4).toString()).toBe("%PDF");
  const loaded = await PDFDocument.load(signed);
  expect(loaded.getPageCount()).toBe(1);
  expect(Buffer.from(signed).toString("latin1")).toMatch(/\/Subtype\s*\/Image/);
  const hits = await page.evaluate(() => ({
    dataFetches: (window as unknown as { __dataFetches?: string[] }).__dataFetches,
    cspHits: (window as unknown as { __cspHits?: string[] }).__cspHits,
  }));
  expect(hits.dataFetches).toEqual([]);
  expect((hits.cspHits ?? []).filter((row) => /connect-src/i.test(row))).toEqual([]);
  expect(watch.violations.filter((row) => /data:image/i.test(row))).toEqual([]);
});

test("drawn Sign all my spots succeeds under strict connect-src CSP", async ({ page }) => {
  test.setTimeout(90_000);
  const pdf = await oneSpotPdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_registration_application`, JSON.stringify({
      index: 7, speed: "regular", payment: "hand", answers: {}, proposedNames: ["Jes Golden", "", ""], owners: [{ name: "Jason" }], ir: false,
    }));
  }, QH);
  await watchCsp(page);
  await applyStrictCsp(page);
  await mockRegistry(page, pdf);
  await openSignStep(page);
  const pad = page.getByLabel("Signature", { exact: true });
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.move(box!.x + 24, box!.y + 40);
  await page.mouse.down();
  await page.mouse.move(box!.x + 160, box!.y + 70, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Sign all my spots" })).toBeEnabled();
  await page.getByRole("button", { name: "Sign all my spots" }).click();
  await expect(page.getByText("1 of 1 signed")).toBeVisible();
  const hits = await page.evaluate(() => ({
    dataFetches: (window as unknown as { __dataFetches?: string[] }).__dataFetches,
    cspHits: (window as unknown as { __cspHits?: string[] }).__cspHits,
  }));
  expect(hits.dataFetches).toEqual([]);
  expect((hits.cspHits ?? []).filter((row) => /connect-src/i.test(row))).toEqual([]);
});

test("Print and sign in ink advances from Sign to Send with Print to mail ready", async ({ page }) => {
  test.setTimeout(90_000);
  const pdf = await oneSpotPdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_registration_application`, JSON.stringify({
      index: 7, speed: "regular", payment: "hand", answers: {}, proposedNames: ["Jes Golden", "", ""], owners: [{ name: "Jason" }], ir: false,
    }));
  }, QH);
  await applyStrictCsp(page);
  await mockRegistry(page, pdf);
  await openSignStep(page);
  await expect(page.getByText(/Step 8 of 9 · Sign/)).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Print and sign in ink" }).click();
  await downloadPromise;
  await expect(page.getByRole("heading", { name: "Print to mail or email AQHA" })).toBeVisible();
  await expect(page.getByText(/Step 9 of 9 · Send/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Print to mail", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print or download the signed PDF" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Mark as mailed/ })).toHaveAttribute("aria-pressed", "true");
});
