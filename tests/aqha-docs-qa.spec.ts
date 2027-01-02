import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "667dc6bc-a2bb-436a-84ae-c066a9557916";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const horse = {
  id: QH,
  ownerId: ME,
  name: "B Grateful",
  breed: "Quarter Horse",
  sex: "stallion",
  foaledYear: 2025,
  color: "Sorrel",
  sire: "Kiss My Hocks",
  dam: "Monica's Favorite",
  status: "breeding",
  trainer: "",
  location: "Texas",
  description: "",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  owned: true,
  registryDocumented: true,
  registrationNumber: "9000001",
  ownershipStatus: "registry_documented",
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
  owners: [{ id: ME, name: "Jason Berry", lead: true, me: true, status: "accepted" }],
};

type FormSpec = {
  key: string;
  title: string;
  category: string;
  missing: string[];
  email?: string | null;
  fillable?: boolean;
  signatureLabels: string[];
  ownerLabels: string[];
};

const FORMS: FormSpec[] = [
  {
    key: "aqha_transfer_report",
    title: "TRANSFER REPORT",
    category: "transfer",
    missing: ["Sold to: Name of buyer", "Buyer email address", "Fee selections: transfer fee / 12-month membership / youth membership", "Areas of interest (marketing checkboxes)"],
    email: null,
    signatureLabels: ["SELLER/AUTHORIZED AGENT'S SIGNATURE", "CARDHOLDER SIGNATURE"],
    ownerLabels: ["Seller", "Cardholder"],
  },
  {
    key: "aqha_registration_application",
    title: "REGISTRATION APPLICATION",
    category: "registration",
    missing: [
      "Breeding method (live cover/transported semen/frozen semen/ICSI/embryo in vivo or in vitro)",
      "Genetic testing selections (DNA/PV, panel, HYPP, coat color)",
      "Demographics: breeding intention",
      "Markings: no markings / dorsal stripe / excessive white",
      "Rush / overnight options",
      "Date of birth (MM/DD/YYYY)",
    ],
    email: "registration@aqha.org",
    signatureLabels: [
      "SIGNATURE of owner of Dam at time of foaling",
      "SIGNATURE of owner/lessee/authorized agent of Stallion",
      "CARDHOLDER SIGNATURE",
    ],
    ownerLabels: ["Dam owner", "Cardholder"],
  },
  {
    key: "aqha_duplicate_certificate",
    title: "DUPLICATE CERTIFICATE",
    category: "certificates",
    missing: ["Part 1: what happened to the certificate (lost / never received / mailed to AQHA / mailed to other individual / other)"],
    email: null,
    signatureLabels: ["RECORD OWNER'S SIGNATURE", "SECONDARY PARTY'S SIGNATURE", "CARDHOLDER SIGNATURE"],
    ownerLabels: ["Owner", "Cardholder"],
  },
  {
    key: "aqha_corrected_certificate",
    title: "CORRECTED CERTIFICATE",
    category: "certificates",
    missing: ["Provide the correct color"],
    email: "registration@aqha.org",
    signatureLabels: ["OWNER/AUTHORIZED AGENT'S SIGNATURE", "CARDHOLDER SIGNATURE"],
    ownerLabels: ["Owner", "Cardholder"],
  },
  {
    key: "aqha_embryo_transfer_enrollment",
    title: "EMBRYO TRANSFER ENROLLMENT",
    category: "breeding",
    missing: ["Lifetime embryo enrollment (checkbox)"],
    email: null,
    signatureLabels: ["SIGNATURE OF PERSON AGREEING TO PAY EXPENSES", "CARDHOLDER SIGNATURE"],
    ownerLabels: ["Owner", "Cardholder"],
  },
  {
    key: "aqha_registration_lease_form",
    title: "REGISTRATION LEASE FORM",
    category: "transfer",
    missing: ["Name of lessee"],
    email: null,
    signatureLabels: ["OWNER/AUTHORIZED AGENT'S SIGNATURE", "LESSEE/AUTHORIZED AGENT'S SIGNATURE", "CARDHOLDER SIGNATURE"],
    ownerLabels: ["Owner", "Cardholder"],
  },
  {
    key: "aqha_stallion_breeding_report",
    title: "STALLION BREEDING REPORT",
    category: "breeding",
    missing: ["Stallion stands south of the equator (checkbox)", "Breeding method (live cover/transported semen/frozen semen/ICSI/embryo in vivo or in vitro)"],
    email: "sbr@aqha.org",
    signatureLabels: ["SIGNATURE OF RECORDED OWNER/AUTHORIZED AGENT/LESSEE OF STALLION AT TIME OF SERVICE", "CARDHOLDER SIGNATURE"],
    ownerLabels: ["Stallion owner", "Cardholder"],
  },
  {
    key: "aqha_horse_name_change",
    title: "HORSE NAME CHANGE FORM",
    category: "name",
    missing: [],
    email: "registration@aqha.org",
    signatureLabels: ["SIGNATURE OF OWNER / AUTHORIZED AGENT", "CARDHOLDER SIGNATURE"],
    ownerLabels: ["Owner", "Cardholder"],
  },
];

function catalogDoc(form: FormSpec) {
  return {
    key: form.key,
    title: form.title,
    category: form.category,
    whoSigns: "The owner signs.",
    notarizationRequired: false,
    fillable: form.fillable !== false,
    officialPageUrl: "https://www.aqha.com/forms-and-resources",
    submission: {
      methods: form.email ? [{ type: "mail" }, { type: "email", to: form.email }] : [{ type: "mail" }],
      methodTypes: form.email ? ["mail", "email"] : ["mail"],
      mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168",
      mailUsps: "AQHA, P.O. Box 200, Amarillo, TX 79168",
      mailOvernight: "American Quarter Horse Association, 1600 Quarter Horse Dr., Amarillo, TX 79104",
      email: form.email ?? null,
      maxAttachmentBytes: form.email === "registration@aqha.org" ? 10485760 : null,
    },
    fees: [],
    feeNote: null,
    rush: { amountUsd: 100, label: "$100 rush" },
    prefill: { total: 8, filled: 4, missing: form.missing },
    filing: { status: "draft" },
    signaturesRequired: 1,
  };
}

async function formPdf(form: FormSpec, cardDateTrap = false) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText(form.title, { x: 48, y: 748, size: 16, font: bold });
  let y = 680;
  for (const label of form.signatureLabels) {
    page.drawLine({ start: { x: 48, y: y + 14 }, end: { x: 360, y: y + 14 }, thickness: 0.8 });
    page.drawText(label, { x: 48, y, size: 10, font });
    y -= 48;
  }
  if (cardDateTrap) {
    const formFields = pdf.getForm();
    const date = formFields.createTextField("undefined_4");
    date.setText("01/15/2026");
    date.addToPage(page, { x: 48, y: 120, width: 80, height: 16 });
    formFields.createTextField("CARD NUMBER").addToPage(page, { x: 48, y: 90, width: 160, height: 16 });
  }
  return Buffer.from(await pdf.save());
}

async function openHorse(page: Page) {
  await page.goto(`/community/horses/${QH}`);
  await expect(page.getByRole("heading", { name: "B Grateful", exact: true })).toBeVisible({ timeout: 20_000 });
  const papers = page.getByRole("button", { name: "Registration & papers" });
  if ((await papers.getAttribute("aria-expanded")) !== "true") await papers.click();
  const forms = page.getByRole("button", { name: "Registry forms", exact: true });
  if ((await forms.getAttribute("aria-expanded")) !== "true") await forms.click();
}

async function openForm(page: Page, title: string) {
  await page.evaluate((horseId) => {
    for (const key of Object.keys(localStorage)) if (key.startsWith(`stayblz.filing.${horseId}.`)) localStorage.removeItem(key);
  }, QH);
  const button = page.locator(".dc-form").filter({ hasText: new RegExp(title, "i") });
  await expect(button).toBeVisible({ timeout: 15_000 });
  await button.click();
  await expect(page.locator("#fw-title")).toBeVisible();
}

async function mockApis(page: Page, opts: {
  forms?: FormSpec[];
  signature?: { method: "typed" | "drawn"; typedName: string | null; pngBase64: string | null; updatedAt: string } | null;
  documentsStatus?: number;
  registryStatus?: number;
  prefillJson?: boolean;
  prefillStatus?: number;
  sendStatus?: number;
  pdfFinal?: boolean;
  cardDateTrap?: boolean;
  fields?: { label: string; input?: string; choices?: string[] }[];
  signatureSpots?: { id?: string; who?: string; owner?: boolean; page?: number; x?: number; y?: number; width?: number; height?: number }[];
  onSignaturePut?: (body: unknown) => void;
  onMarkingsConfirm?: (body: unknown) => void;
  markingsConfirmStatus?: number;
} = {}) {
  const forms = opts.forms ?? FORMS;
  const pdfs = new Map<string, Buffer>();
  for (const form of forms) pdfs.set(form.key, await formPdf(form, !!opts.cardDateTrap));
  let saved = opts.signature ?? null;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason Berry", email: "owner@example.test", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true, registryFilings: true } });
    }
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      if (opts.registryStatus) return route.fulfill({ status: opts.registryStatus, json: { error: "Registry documents are temporarily unavailable. Please try again." } });
      return route.fulfill({
        json: {
          breed: "Quarter Horse",
          registry: "AQHA",
          groups: [...new Set(forms.map((form) => form.category))].map((category) => ({
            category,
            documents: forms.filter((form) => form.category === category).map((form) => ({
              ...catalogDoc(form),
              fields: opts.fields,
              officialFormUrl: "https://www.aqha.com/forms-and-resources",
              replyToEmail: "owner@example.test",
              signatureSpots: opts.signatureSpots ?? form.signatureLabels.map((label, index) => ({
                id: `${form.key}-${index}`,
                who: /cardholder/i.test(label) ? "Cardholder" : /stallion/i.test(form.key) ? "Stallion owner" : /lessee/i.test(label) ? "Lessee" : /seller/i.test(label) ? "Seller" : /foaling/i.test(label) ? "Dam owner" : "Owner",
                owner: /stallion/i.test(form.key) || !/lessee|buyer|secondary/i.test(label),
              })),
            })),
          })),
        },
      });
    }
    if (path === `/api/my-horses/${QH}/documents` || path === `/api/my-horses/${QH}/filings/documents`) {
      if (opts.documentsStatus) return route.fulfill({ status: opts.documentsStatus, json: { error: "Horse care is temporarily unavailable. Please try again." } });
      return route.fulfill({ json: { documents: [] } });
    }
    if (path === "/api/registry-documents/signature") {
      if (request.method() === "PUT") {
        const body = request.postDataJSON() as { method: "typed" | "drawn"; typedName?: string; pngBase64?: string };
        opts.onSignaturePut?.(body);
        saved = { method: body.method, typedName: body.typedName ?? null, pngBase64: body.pngBase64 ?? null, updatedAt: "2027-01-02T00:00:00.000Z" };
        return route.fulfill({ json: { signature: saved } });
      }
      if (request.method() === "DELETE") {
        saved = null;
        return route.fulfill({ json: { ok: true, signature: null } });
      }
      return route.fulfill({ json: { signature: saved } });
    }
    if (path.includes("/horse-papers") || path.endsWith("/papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (path.endsWith("/markings") && request.method() === "GET") return route.fulfill({ json: { status: "confirmed", markings: { description: "None" }, svg: null } });
    if (path.endsWith("/markings/confirm")) {
      opts.onMarkingsConfirm?.(request.postDataJSON());
      if (opts.markingsConfirmStatus === 503) {
        return route.fulfill({ status: 503, json: { error: "Marking confirmation is not available yet.", code: "schema_pending" } });
      }
      return route.fulfill({ json: { status: "confirmed", markings: { description: "QA Test star" }, svg: "" } });
    }
    if (path.endsWith("/filing-photos/check")) return route.fulfill({ json: { ok: true, issues: [] } });
    if (path.endsWith("/registry-inbox")) return route.fulfill({ json: { address: "reg@example.test" } });
    if (request.method() === "POST" && path.endsWith("/email-aqha") && opts.sendStatus) {
      return route.fulfill({ status: opts.sendStatus, json: { error: "AQHA email is temporarily unavailable. Please try again." } });
    }
    if (request.method() === "POST" && path.endsWith("/prefill")) {
      if (opts.prefillStatus) return route.fulfill({ status: opts.prefillStatus, json: { error: "The form could not be prepared. Please try again." } });
      if (opts.prefillJson) {
        return route.fulfill({ json: { mode: "values", values: [{ label: "Horse", value: "B Grateful" }], missing: [], officialUrl: "https://www.aqha.com/international-registration-application" } });
      }
      const key = decodeURIComponent(path.split("/").slice(-2, -1)[0] ?? "");
      return route.fulfill({
        status: 200,
        contentType: "application/pdf",
        headers: opts.pdfFinal ? { "X-Stayblz-Pdf-Final": "1" } : undefined,
        body: pdfs.get(key) ?? [...pdfs.values()][0],
      });
    }
    if (request.method() === "GET" && (path === "/api/ai/status" || path === "/api/claim-game/status")) {
      return route.fulfill({ json: { available: false, complimentary: false, hasAccess: false } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

async function passPhotos(page: Page) {
  if (!(await page.getByRole("heading", { name: "Four photos" }).isVisible().catch(() => false))) return;
  const inputs = page.locator(".fw-tile input[type='file']");
  if (!(await inputs.first().isVisible().catch(() => false))) return;
  for (let i = 0; i < 4; i += 1) {
    if (!(await page.getByRole("heading", { name: "Four photos" }).isVisible().catch(() => false))) return;
    try {
      await inputs.nth(i).setInputFiles({ name: `side-${i}.png`, mimeType: "image/png", buffer: PNG }, { timeout: 4_000 });
    } catch {
      return;
    }
  }
  await expect(page.getByRole("heading", { name: "Four photos" })).toHaveCount(0, { timeout: 10_000 });
  if (await page.getByRole("heading", { name: /Mark the white markings|Markings drawn/ }).isVisible().catch(() => false)) {
    await page.locator(".fw-screen textarea").fill("None noted");
    const ready = page.getByRole("button", { name: "Looks right" });
    await expect(ready).toBeEnabled();
    await ready.click();
  }
}

async function advanceTo(page: Page, heading: string | RegExp) {
  await passPhotos(page);
  for (let i = 0; i < 28; i += 1) {
    if (await page.getByRole("heading", { name: heading }).isVisible().catch(() => false)) return;
    await passPhotos(page);
    const looks = page.getByRole("button", { name: "Looks right" });
    if (await looks.isVisible().catch(() => false) && await looks.isEnabled().catch(() => false)) {
      await looks.click();
      continue;
    }
    const choice = page.locator(".fw-screen [role='radio'], .fw-screen [role='checkbox']").first();
    if (await choice.isVisible().catch(() => false) && (await choice.getAttribute("aria-checked")) !== "true") {
      await choice.click();
    }
    const next = page.getByRole("dialog").getByRole("button", { name: "Next", exact: true });
    if (await next.isVisible().catch(() => false)) {
      const heading = ((await page.locator(".fw-screen h3").first().textContent().catch(() => "")) ?? "").trim();
      const text = page.locator(".fw-screen input[type='text'], .fw-screen input:not([type]), .fw-screen input[type='email']").first();
      if (await text.isVisible().catch(() => false) && !(await text.inputValue())) {
        await text.fill(/date|birth/i.test(heading) ? "01/15/2026" : "QA value");
      }
      if (await next.isEnabled()) await next.click();
      else break;
      continue;
    }
    const regular = page.getByRole("radio", { name: /^Regular/ }).or(page.getByRole("button", { name: /^Regular/ }));
    if (await regular.isVisible().catch(() => false)) {
      if ((await regular.getAttribute("aria-checked")) !== "true" && (await regular.getAttribute("aria-pressed")) !== "true") await regular.click();
      await expect(page.getByRole("heading", { name: "How fast should it go?" })).toHaveCount(0, { timeout: 5_000 });
      continue;
    }
    const account = page.getByRole("button", { name: /Bill my general account/ });
    if (await account.isVisible().catch(() => false)) {
      await account.click();
      await expect(page.getByRole("heading", { name: "How will you pay?" })).toHaveCount(0, { timeout: 5_000 });
      continue;
    }
    break;
  }
  await expect(page.getByRole("heading", { name: heading })).toBeVisible({ timeout: 15_000 });
}

test.describe("AQHA documents QA", () => {
  test.describe.configure({ timeout: 90_000 });
  test("choice questions are radios or checkboxes, not free text", async ({ page }) => {
    await mockApis(page, { forms: [FORMS[0]] });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "Transfer Report");
    await advanceTo(page, /Fee selections/);
    await expect(page.locator(".fw-screen [role='checkbox'], .fw-screen [role='radio']").first()).toBeVisible();
    await expect(page.locator(".fw-screen input[type='text']")).toHaveCount(0);
  });

  for (const form of FORMS) {
    test(`${form.title} sign step lists every required signature spot`, async ({ page }) => {
      test.setTimeout(90_000);
      await mockApis(page, { forms: [form] });
      await page.setViewportSize({ width: 390, height: 844 });
      await openHorse(page);
      await openForm(page, form.title);
      await advanceTo(page, "Sign here");
      const started = Date.now();
      await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 10_000 });
      await expect(page.locator(".fw-sign-spot")).toHaveCount(form.signatureLabels.length, { timeout: 10_000 });
      expect(Date.now() - started).toBeLessThan(10_000);
      await expect(page.getByText("0 of 0 signed")).toHaveCount(0);
      for (const who of form.ownerLabels) {
        await expect(page.locator(".fw-sign-labels").getByText(who, { exact: false }).first()).toBeVisible();
      }
    });
  }

  test("saved signature can be stored once and tapped on the next document", async ({ page }) => {
    test.setTimeout(120_000);
    const puts: unknown[] = [];
    await mockApis(page, { forms: [FORMS[7], FORMS[0]], onSignaturePut: (body) => puts.push(body) });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "Horse Name Change");
    await advanceTo(page, "Sign here");
    await page.getByLabel("Type my name").fill("Jason Berry");
    await page.getByRole("button", { name: "Save signature" }).click();
    await expect.poll(() => puts.length).toBeGreaterThan(0);
    await expect(page.getByRole("button", { name: "Sign with saved signature" })).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await openForm(page, "Transfer Report");
    await advanceTo(page, "Sign here");
    await expect(page.getByRole("button", { name: "Sign with saved signature" })).toBeVisible();
    await page.getByRole("button", { name: "Sign with saved signature" }).click();
    await expect(page.locator(".fw-sign-spot.is-signed")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Sign all my spots" })).toHaveCount(0);
  });

  test("mail-only forms do not say email AQHA; email forms keep Email to AQHA", async ({ page }) => {
    test.setTimeout(120_000);
    await mockApis(page, { forms: [FORMS[0], FORMS[3]] });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "Transfer Report");
    await advanceTo(page, "Sign here");
    await page.getByLabel("Type my name").fill("Jason Berry");
    await page.getByRole("button", { name: "Sign all my spots" }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Print to mail", exact: true, level: 3 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Email to AQHA" })).toHaveCount(0);
    await expect(page.getByText(/or email it straight to AQHA/i)).toHaveCount(0);
    await page.getByRole("button", { name: "Close" }).click();
    await openForm(page, "Corrected Certificate");
    await advanceTo(page, "Sign here");
    await page.getByLabel("Type my name").fill("Jason Berry");
    await page.getByRole("button", { name: "Sign all my spots" }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("button", { name: "Email to AQHA" })).toBeVisible();
  });

  test("stallion breeding report has card and general-account payment", async ({ page }) => {
    await mockApis(page, { forms: [FORMS[6]] });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "Stallion Breeding Report");
    await advanceTo(page, "How will you pay?");
    await expect(page.getByRole("button", { name: /Bill my general account/ })).toBeVisible();
    await expect(page.getByLabel("Card number")).toBeVisible();
  });

  test("international registration sign step does not stall when prefill returns values", async ({ page }) => {
    test.setTimeout(60_000);
    await mockApis(page, {
      prefillJson: true,
      forms: [{
        key: "aqha_international_registration_application",
        title: "INTERNATIONAL REGISTRATION APPLICATION",
        category: "registration",
        missing: ["International Registration Number"],
        email: "internationalreg@aqha.org",
        fillable: false,
        signatureLabels: ["SIGNATURE OF OWNER"],
        ownerLabels: ["Owner"],
      }],
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "International Registration");
    await advanceTo(page, "Sign here");
    await expect(page.getByText("Preparing the form…")).toHaveCount(0, { timeout: 8_000 });
    await expect(page.getByRole("link", { name: "Open official AQHA form" }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible({ timeout: 8_000 });
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: /Print to mail or email AQHA/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open official AQHA form" })).toBeVisible();
  });

  test("discard closes the form and says the draft was discarded", async ({ page }) => {
    await mockApis(page, { forms: [FORMS[0]] });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "Transfer Report");
    await page.getByRole("button", { name: "Looks right" }).click();
    await page.getByRole("button", { name: "Discard draft" }).click();
    await page.getByRole("alertdialog", { name: "Discard this draft?" }).getByRole("button", { name: "Discard" }).click();
    await expect(page.getByRole("alertdialog", { name: "Discard this draft?" })).toHaveCount(0);
    await expect(page.locator("#fw-title")).toHaveCount(0);
    await expect(page.getByText(/draft discarded/i)).toBeVisible();
  });

  test("documents flow does not throw React #310 and 503s are retryable", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await mockApis(page, { documentsStatus: 503, registryStatus: 503 });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
    await expect(page.getByText(/temporarily unavailable/i).first()).toBeVisible();
    expect(errors.filter((line) => /#310|Rendered more hooks/i.test(line)), errors.join("\n")).toEqual([]);
  });

  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    test(`follow-up QA inputs, radios, and retry at ${viewport.width}px`, async ({ page }) => {
      test.setTimeout(120_000);
      await mockApis(page, {
        forms: [FORMS[1], FORMS[3], FORMS[0], FORMS[5], FORMS[2], FORMS[7]],
        fields: [
          { label: "Genetic testing selections (DNA/PV, panel, HYPP, coat color)", input: "checkbox", choices: ["DNA/PV", "Panel", "HYPP", "Coat color"] },
          { label: "Demographics: breeding intention", input: "choice", choices: ["Racing", "Showing"] },
          { label: "Markings: no markings / dorsal stripe / excessive white", input: "checkbox", choices: ["No markings", "Dorsal stripe"] },
          { label: "Rush / overnight options", input: "choice", choices: ["Regular", "Rush"] },
          { label: "Date of birth (MM/DD/YYYY)", input: "date" },
        ],
      });
      await page.setViewportSize(viewport);
      await openHorse(page);
      await openForm(page, "Registration Application");
      await advanceTo(page, /Date of birth/);
      await expect(page.getByPlaceholder("MM/DD/YYYY")).toBeVisible();
      await page.getByRole("button", { name: "Close" }).click();
      await openForm(page, "Registration Application");
      await advanceTo(page, /Genetic testing/);
      await expect(page.locator(".fw-screen [role='checkbox']").first()).toBeVisible();
      await page.getByRole("button", { name: "Close" }).click();
      await openForm(page, "Registration Application");
      await advanceTo(page, /Demographics/);
      await expect(page.locator(".fw-screen [role='radio']").first()).toBeVisible();
      await page.getByRole("button", { name: "Close" }).click();
      await openForm(page, "Registration Application");
      await advanceTo(page, /Markings: no markings/);
      await expect(page.locator(".fw-screen [role='checkbox']").first()).toBeVisible();
      await page.getByRole("button", { name: "Close" }).click();
      await openForm(page, "Registration Application");
      await advanceTo(page, /Rush \/ overnight/);
      await expect(page.locator(".fw-screen [role='radio']").first()).toBeVisible();
      await page.getByRole("button", { name: "Close" }).click();
      await page.evaluate((horseId) => {
        for (const key of Object.keys(localStorage)) if (key.startsWith(`stayblz.filing.${horseId}.`)) localStorage.removeItem(key);
      }, QH);

      await openForm(page, "Corrected Certificate");
      await advanceTo(page, /COLOR - correct horse color/);
      await expect(page.getByRole("heading", { name: /COLOR - correct horse color/ })).toBeVisible();
      await page.getByRole("button", { name: "Close" }).click();

      await openForm(page, "Transfer Report");
      await advanceTo(page, /Date of sale/);
      await expect(page.getByPlaceholder("MM/DD/YYYY")).toBeVisible();
      await page.getByPlaceholder("MM/DD/YYYY").fill("01/02/2027");
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await advanceTo(page, "Sign here");
      await expect(page.locator(".fw-sign-labels").getByText("Seller").first()).toBeVisible();
      await expect(page.locator(".fw-sign-labels").getByText("You", { exact: true })).toHaveCount(0);
      await page.getByRole("button", { name: "Close" }).click();

      await openForm(page, "Registration Lease Form");
      await advanceTo(page, "Lease start date");
      await page.getByPlaceholder("MM/DD/YYYY").fill("01/01/2027");
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Lease end date" })).toBeVisible();
      await page.getByRole("button", { name: "Close" }).click();

      await openForm(page, "Duplicate Certificate");
      await advanceTo(page, "Secondary party name");
      await expect(page.getByRole("heading", { name: "Secondary party name" })).toBeVisible();
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Secondary party address" })).toBeVisible();
      await page.getByRole("button", { name: "Close" }).click();

      await openForm(page, "Horse Name Change");
      await expect(page.getByText("9000001")).toBeVisible();
      await advanceTo(page, "How fast should it go?");
      await expect(page.getByRole("radio", { name: /Regular/ })).toBeVisible();
      await expect(page.getByRole("radio", { name: /Rush/ })).toBeVisible();
    });
  }

  test("prefill and send 503s show Try again", async ({ page }) => {
    await mockApis(page, { forms: [FORMS[3]], prefillStatus: 503 });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "Corrected Certificate");
    await advanceTo(page, "Sign here");
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("transfer send step shows owner Reply-To and buyer email", async ({ page }) => {
    test.setTimeout(120_000);
    await mockApis(page, { forms: [{ ...FORMS[0], missing: ["Buyer email address"] }] });
    await page.setViewportSize({ width: 1280, height: 800 });
    await openHorse(page);
    await openForm(page, "Transfer Report");
    await advanceTo(page, /Buyer email/);
    await page.locator(".fw-screen input[type='email']").fill("buyer@example.test");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await advanceTo(page, "Sign here");
    await page.getByLabel("Type my name").fill("Jason Berry");
    await page.getByRole("button", { name: "Sign all my spots" }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByText(/Reply-To:/)).toBeVisible();
    await expect(page.getByText("Buyer email:")).toBeVisible();
    await expect(page.getByText("buyer@example.test").first()).toBeVisible();
  });

  test("final PDF download keeps backend bytes and does not restamp card dates", async ({ page }) => {
    test.setTimeout(120_000);
    await mockApis(page, { forms: [FORMS[0]], pdfFinal: true, cardDateTrap: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    await openHorse(page);
    await openForm(page, "Transfer Report");
    await advanceTo(page, "How will you pay?");
    await page.getByLabel("Name on card").fill("Ann Archer");
    await page.getByLabel("Card number").fill("4111111111111111");
    await page.getByLabel("Expiry").fill("12/29");
    await page.getByRole("button", { name: "Use this card on the PDF" }).click();
    await expect(page.getByRole("heading", { name: "How will you pay?" })).toHaveCount(0, { timeout: 5_000 });
    await advanceTo(page, "Sign here");
    await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
    await page.getByLabel("Type my name").fill("Jason Berry");
    await page.getByRole("button", { name: "Sign all my spots" }).click();
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Print or download the signed PDF" }).click();
    const download = await downloadPromise;
    const file = await download.path();
    const bytes = file ? await import("node:fs").then((fs) => fs.readFileSync(file)) : Buffer.alloc(0);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getForm().getTextField("undefined_4").getText()).toBe("01/15/2026");
    expect(pdf.getForm().getTextField("CARD NUMBER").getText() ?? "").not.toMatch(/4242|4111/);
  });

  test("signature spots render backend role labels as-is", async ({ page }) => {
    await mockApis(page, {
      forms: [FORMS[6]],
      signatureSpots: [
        { id: "sbr-owner", who: "Stallion owner", owner: true, page: 1, x: 48, y: 680, width: 220, height: 18 },
        { id: "sbr-card", who: "Cardholder", owner: true, page: 1, x: 48, y: 632, width: 180, height: 16 },
      ],
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "Stallion Breeding Report");
    await advanceTo(page, "Sign here");
    await expect(page.locator(".fw-sign-labels").getByText("Stallion owner").first()).toBeVisible();
    await expect(page.locator(".fw-sign-labels").getByText("You", { exact: true })).toHaveCount(0);
  });

  test("markings confirm keeps spaces and schema_pending shows Try again", async ({ page }) => {
    const puts: unknown[] = [];
    await mockApis(page, { forms: [FORMS[1]], markingsConfirmStatus: 503, onMarkingsConfirm: (body) => puts.push(body) });
    await page.setViewportSize({ width: 390, height: 844 });
    await openHorse(page);
    await openForm(page, "Registration Application");
    await expect(page.getByRole("heading", { name: "Four photos" })).toBeVisible();
    const inputs = page.locator(".fw-tile input[type='file']");
    for (let i = 0; i < 4; i += 1) {
      await inputs.nth(i).setInputFiles({ name: `side-${i}.png`, mimeType: "image/png", buffer: PNG });
    }
    await expect(page.getByRole("heading", { name: /Mark the white markings|Markings drawn/ })).toBeVisible({ timeout: 10_000 });
    await page.locator(".fw-screen textarea").fill("QA Test star");
    await page.getByRole("button", { name: "Looks right" }).click();
    await expect(page.getByText(/not available yet/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(puts[0]).toMatchObject({ description: "QA Test star" });
  });
});
