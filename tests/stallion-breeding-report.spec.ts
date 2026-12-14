import { expect, test, type Page } from "@playwright/test";

const TB = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";
const LOCKED = "33333333-3333-4333-8333-333333333333";
const AGENT = "44444444-4444-4444-8444-444444444444";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);

const profile = (id: string, name: string, breed: string) => ({
  id,
  name,
  breed,
  foaled: 2016,
  color: "Bay",
  heightIn: 64,
  country: "US",
  sire: "Island Storm",
  dam: "Quiet Harbor",
  damSire: "Harbor Light",
  farm: "Island Farm",
  location: breed === "quarter_horse" ? "Weatherford, Texas" : "Lexington, Kentucky",
  region: breed === "quarter_horse" ? "US-TX" : "US-KY",
  seasonYear: 2026,
  fee: 500000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  availability: "open",
  methods: ["live_cover"],
  firstSeason: 2021,
  ownerName: "Olive Owner",
  raceRecord: { starts: 8, wins: 3, places: 2, shows: 1, earnings: 12000000, currency: "USD" },
  featured: false,
  saves: 1,
  saved: false,
  mine: false,
  status: "published",
  registry: breed === "quarter_horse" ? "AQHA" : "The Jockey Club",
  registration: breed === "quarter_horse" ? "1234567" : "TJC900",
  feeNote: "",
  bookingFee: null,
  shippingNote: "",
  programs: "",
  pedigree: { s: "Island Storm", d: "Quiet Harbor" },
  highlights: [],
  genetics: {},
  description: "A kind stallion.",
  inquiriesOpen: false,
  media: [],
  documents: [],
  offspring: null,
  owner: null,
  photo: null,
});

const tbReport = {
  access: "owner",
  stallion: { id: TB, name: "Panther Island", breed: "thoroughbred" },
  seasonYear: 2026,
  registry: "JC",
  documentKey: "jc_report_of_mares_bred",
  form: "Report of Mares Bred",
  deadline: "August 1 of the breeding year. Mares bred on Southern Hemisphere time should be reported as soon as possible.",
  deadlineSource: "https://www.registry.jockeyclub.com/registryIncludes/pdfs/rule_book.pdf",
  onlineUrl: "https://registry.jockeyclub.com",
  fillable: false,
  breedingMethods: ["live_cover"],
  fees: [],
  feeNote: "Check current fee",
  submission: { methods: [], steps: [], mailAddress: null, email: null },
  candidates: [{
    inquiryId: "mare-1",
    name: "Aintnoloveinoklahoma",
    registrationNumber: "19001234",
    ownerOfRecord: "Mare Owner With A Very Long Farm Name",
    method: "live_cover",
    coverStart: null,
    coverEnd: null,
    included: false,
  }],
  report: null,
};

const qhReport = {
  ...tbReport,
  stallion: { id: QH, name: "Docs Royal", breed: "quarter_horse" },
  registry: "AQHA",
  documentKey: "aqha_stallion_breeding_report",
  form: "STALLION BREEDING REPORT",
  deadline: "November 30 of the breeding year. June 30 if the stallion stands south of the equator.",
  deadlineSource: "https://www.aqha.com/-/how-to-file-a-stallion-breeding-report-online",
  onlineUrl: "https://aqhaservices.aqha.com/members/ownership/stallionBreedingReport",
  fillable: true,
  breedingMethods: ["live_cover", "cooled", "frozen"],
  fees: [{ label: "Per mare exposed", amountUsd: 10, sourceUrl: "https://www.aqha.com/aqha-fees", verifiedOn: "2026-12-12" }],
  feeNote: null,
  submission: {
    methods: [
      { type: "email", to: "sbr@aqha.org", address: null, mailto: "mailto:sbr@aqha.org?subject=Docs%20Royal%20%E2%80%94%20Stallion%20Breeding%20Report", notes: "" },
      { type: "mail", to: null, address: "AQHA, P.O. Box 200, Amarillo, TX 79168", notes: "Mail the signed report." },
    ],
    mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168",
    email: "sbr@aqha.org",
  },
};

async function mock(page: Page, role: "member" | "admin" | "guest", flag = true) {
  const decided = new Set<string>();
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      if (role === "guest") return route.fulfill({ status: 401, json: { error: "Not signed in." } });
      return route.fulfill({ json: { user: { id: "member", username: "olive", displayName: "Olive Owner", role } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { stallionBreedingReport: flag, registryDocumentCenter: false } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === `/api/public/stallions/${TB}`) return route.fulfill({ json: { stallion: profile(TB, "Panther Island", "thoroughbred") } });
    if (path === `/api/public/stallions/${QH}`) return route.fulfill({ json: { stallion: profile(QH, "Docs Royal", "quarter_horse") } });
    if (path === `/api/public/stallions/${LOCKED}`) return route.fulfill({ json: { stallion: profile(LOCKED, "Locked Island", "thoroughbred") } });
    if (path === `/api/public/stallions/${TB}/breeding-report`) return route.fulfill({ json: { exists: false } });
    if (path === `/api/public/stallions/${QH}/breeding-report`) return route.fulfill({ json: { exists: true } });
    if (path === `/api/public/stallions/${LOCKED}/breeding-report`) return route.fulfill({ json: { exists: true } });
    if (path === `/api/stallions/${TB}/breeding-reports` && method === "GET") return route.fulfill({ json: tbReport });
    if (path === `/api/stallions/${QH}/breeding-reports` && method === "GET") return route.fulfill({ json: qhReport });
    if (path === `/api/stallions/${LOCKED}/breeding-reports`) return route.fulfill({ status: 403, json: { error: "Only a registry-documented owner or an approved agent can prepare this report.", code: "not_verified" } });
    if (path === `/api/stallions/${TB}/breeding-reports` && method === "POST") {
      const body = route.request().postDataJSON() as { mares: { name: string; confirmed: boolean; datesConfirmed: boolean }[] };
      const kept = body.mares.filter((mare) => mare.confirmed);
      return route.fulfill({ status: 201, json: { report: { id: "rep-1", seasonYear: 2026, status: "draft", mares: kept.map((mare) => ({ ...mare, coverStart: mare.datesConfirmed ? "2026-03-12" : null, coverEnd: mare.datesConfirmed ? "2026-03-13" : null, registrationNumber: "19001234", ownerOfRecord: "Mare Owner", method: "live_cover" })) } } });
    }
    if (path === `/api/stallions/${TB}/breeding-reports/prefill`) {
      return route.fulfill({
        json: {
          mode: "values",
          openLabel: "Open on Jockey Club",
          onlineUrl: "https://registry.jockeyclub.com",
          values: [{ label: "Stallion", value: "Panther Island", source: "stallion.name" }, { label: "Aintnoloveinoklahoma", value: "19001234", source: "report.mare" }],
        },
      });
    }
    if (path === `/api/stallions/${QH}/breeding-reports/prefill`) {
      return route.fulfill({ status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4\n") });
    }
    if (path === `/api/stallions/${LOCKED}/breeding-agents` && method === "POST") {
      return route.fulfill({ status: 201, json: { agent: { id: AGENT, status: "pending" } } });
    }
    if (path === "/api/admin/breeding-report-agents" && method === "GET") {
      const status = url.searchParams.get("status") || "pending";
      const pending = status === "pending" && !decided.has(AGENT);
      return route.fulfill({
        json: {
          agents: pending
            ? [{
                id: AGENT,
                status: "pending",
                requestedAt: "2026-12-12T18:00:00.000Z",
                requester: { id: "ben", name: "Ben Bishop" },
                stallion: { id: TB, name: "Panther Island" },
                farm: null,
                proofUrl: "https://files.example/proof",
              }]
            : [],
        },
      });
    }
    if (path === `/api/stallions/breeding-agents/${AGENT}` && method === "POST") {
      const body = route.request().postDataJSON() as { decision: string };
      decided.add(AGENT);
      return route.fulfill({ json: { agent: { id: AGENT, status: body.decision === "approve" ? "approved" : "revoked" } } });
    }
    if (path === "/api/admin/stables") return route.fulfill({ json: { stables: [] } });
    if (path.startsWith("/api/admin/")) return route.fulfill({ json: {} });
    if (path.startsWith("/api/care") || path.includes("/claims") || path.includes("/transfers")) return route.fulfill({ json: { claims: [], transfers: [], evidence: [] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const settle = (page: Page) => page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });

test("a documented owner prepares a Thoroughbred and a Quarter Horse breeding report", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await mock(page, "member");
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto(`/stallions/${TB}`);
    await settle(page);
    await expect(page.getByRole("heading", { name: "Breeding report" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Report of Mares Bred" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Frozen" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Live cover", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Embryo/ })).toHaveCount(0);
    await expect(page.getByText("Live cover only (Jockey Club rules)")).toBeVisible();
    await expect(page.getByRole("link", { name: /August 1/ })).toHaveAttribute("href", /rule_book\.pdf/);
    await expect(page.getByRole("link", { name: "Check current fee" })).toBeVisible();
    await expect(page.getByText("Stayblz never submits this report. The farm signs it and files it.")).toBeVisible();
    expect(await page.getByRole("button", { name: "Confirm mare" }).evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    if (size.width === 1280) {
      await page.getByRole("button", { name: "Confirm mare" }).click();
      await expect(page.getByText("1 mare confirmed")).toBeVisible();
      await page.getByRole("button", { name: "Choose a date" }).first().click();
      await page.getByRole("dialog", { name: "First cover" }).getByRole("button", { name: "12", exact: true }).click();
      await page.getByRole("button", { name: "Choose a date" }).first().click();
      await page.getByRole("dialog", { name: "Last cover" }).getByRole("button", { name: "13", exact: true }).click();
      await page.getByRole("button", { name: "Confirm dates" }).click();
      await expect(page.getByRole("button", { name: "Dates confirmed" })).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "Save report" }).click();
      await expect(page.getByText("1 mare saved. Unconfirmed mares were left off.")).toBeVisible();
      await expect(page.getByRole("region", { name: "Breeding report" }).getByText("Panther Island")).toBeVisible();
      await expect(page.getByRole("link", { name: "Open on Jockey Club" })).toBeVisible();
      await page.getByRole("heading", { name: "Breeding report" }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: "/opt/cursor/artifacts/breeding-tb-1280.png" });
    }
    if (size.width === 390) {
      const confirm = page.getByRole("button", { name: "Confirm mare" });
      await confirm.evaluate((node) => node.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: "/opt/cursor/artifacts/breeding-tb-390-unconfirmed.png" });
      await confirm.click();
      await expect(page.getByRole("button", { name: "Confirmed" })).toHaveAttribute("aria-pressed", "true");
      await page.screenshot({ path: "/opt/cursor/artifacts/breeding-tb-390-confirmed.png" });
    }
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/stallions/${QH}`);
  await settle(page);
  await expect(page.getByRole("heading", { name: "Stallion Breeding Report" })).toBeVisible();
  await expect(page.getByRole("link", { name: /November 30/ })).toBeVisible();
  await expect(page.getByText("$10")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download prefilled PDF" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Live cover" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cooled" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Frozen" })).toBeVisible();
  await page.getByRole("button", { name: "Email", exact: true }).click();
  await expect(page.getByText("sbr@aqha.org")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open email" })).toHaveCSS("color", "rgb(255, 255, 255)");
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await page.getByRole("heading", { name: "Where to send it" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "/opt/cursor/artifacts/breeding-qh-email-1280.png" });
  expect(problems).toEqual([]);
});

test("a farm without access can request it, and a visitor only sees that a report is on file", async ({ page }) => {
  await mock(page, "member");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/stallions/${LOCKED}`);
  await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
  await expect(page.getByRole("heading", { name: "Request agent access" })).toBeVisible();
  await expect(page.getByText("Season report on file")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm", exact: true })).toHaveCount(0);
  expect(await page.getByRole("button", { name: /Drop proof/ }).evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await page.getByRole("heading", { name: "Request agent access" }).evaluate((node) => node.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: "/opt/cursor/artifacts/breeding-request-390.png" });
  await page.locator(`#br-proof-${LOCKED}`).setInputFiles({ name: "proof.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await expect(page.getByRole("button", { name: "Send request" })).toBeVisible();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText(/Request pending/)).toBeVisible();

});

test("a signed-out visitor only sees that a season report is on file", async ({ page }) => {
  await mock(page, "guest");
  await page.goto(`/stallions/${LOCKED}`);
  await expect(page.getByText("Season report on file")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Request agent access" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Breeding report" })).toHaveCount(0);
});

test("the breeding report stays hidden when the feature is off", async ({ page }) => {
  await mock(page, "member", false);
  await page.goto(`/stallions/${TB}`);
  await page.waitForResponse((response) => response.url().includes("/api/features"));
  await expect(page.getByRole("heading", { name: "Panther Island", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Breeding report" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Request agent access" })).toHaveCount(0);
});

test("staff see pending breeding-report requests and can approve one", async ({ page }) => {
  await mock(page, "admin");
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/stallions/admin/breeding-reports");
    await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
    await expect(page.getByRole("heading", { name: "Breeding report agents", level: 2 })).toBeVisible();
    await expect(page.getByText("Ben Bishop")).toBeVisible();
    await expect(page.getByRole("link", { name: "Panther Island" })).toBeVisible();
    await expect(page.getByRole("link", { name: "View proof" })).toHaveAttribute("href", "https://files.example/proof");
    await expect(page.getByText("Dec 12, 2026")).toBeVisible();
    expect(await page.getByRole("button", { name: "Approve Ben Bishop for Panther Island" }).evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    if (size.width === 1280) {
      await page.getByRole("heading", { name: "Breeding report agents", level: 2 }).evaluate((node) => node.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: "/opt/cursor/artifacts/breeding-agents-1280.png" });
    }
  }
  await page.getByRole("button", { name: "Approve Ben Bishop for Panther Island" }).click();
  await expect(page.getByText("Ben Bishop can prepare the report for Panther Island.")).toBeVisible();
  await expect(page.getByText("No pending requests.")).toBeVisible();
});
