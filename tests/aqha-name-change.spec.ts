import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";

const horse = {
  id: QH,
  ownerId: ME,
  name: "Bugs Money June",
  breed: "Quarter Horse",
  sex: "mare",
  foaledYear: 2025,
  color: "Bay",
  sire: "One Sire",
  dam: "One Dam",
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
  registrationNumber: "6123456",
  ownershipStatus: "registry_documented",
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Ann Archer", headline: "Owner", isFollowing: false, me: true },
  owners: [
    { id: ME, name: "Ann Archer", lead: true, me: true, status: "accepted" },
    { id: "33333333-3333-4333-8333-333333333333", name: "Ben Bishop", lead: false, me: false, status: "accepted" },
  ],
};

const form = {
  key: "aqha_horse_name_change",
  title: "HORSE NAME CHANGE FORM",
  category: "name",
  whoSigns: "Owner / authorized agent",
  notarizationRequired: false,
  submission: {
    methods: [
      { type: "mail", address: "AQHA, P.O. Box 200, Amarillo, TX 79168" },
      { type: "email", to: "registration@aqha.org" },
    ],
    methodTypes: ["mail", "email"],
    mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168",
    mailUsps: "AQHA, P.O. Box 200, Amarillo, TX 79168",
    mailOvernight: "American Quarter Horse Association, 1600 Quarter Horse Dr., Amarillo, TX 79104",
    email: "registration@aqha.org",
    maxAttachmentBytes: 10485760,
  },
  fees: [{ label: "Horse name change fee", amountUsd: 100, memberOrNot: "member" }],
  feeNote: null,
  rush: { amountUsd: 100, label: "$100 rush" },
  cardSurcharge: "Paying by credit card adds a nonrefundable 3% transaction fee.",
  prefill: { total: 10, filled: 8, missing: ["New name choice(s) (max 20 characters and spaces, in order of preference)"] },
  filing: { status: "draft" },
  foaledYear: 2025,
  originalCertificateRequired: true,
  originalCertificateHint: "AQHA Rule REG118: for a horse foaled before 2027, send the original Certificate of Registration with this form.",
  originalCertificateRule: "REG118",
  signaturesRequired: 1,
};

type SavedSignature = { method: string; typedName: string | null; pngBase64: string | null; updatedAt: string } | null;

async function nameChangePdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText("HORSE NAME CHANGE FORM", { x: 48, y: 748, size: 16, font: bold });
  page.drawText("1)  2)  3)", { x: 48, y: 700, size: 11, font });
  const fields = pdf.getForm();
  fields.createTextField("1").addToPage(page, { x: 72, y: 692, width: 200, height: 18, borderWidth: 0 });
  fields.createTextField("SIGNATURE of owner / authorized agent").addToPage(page, { x: 48, y: 220, width: 320, height: 22, borderWidth: 0 });
  page.drawLine({ start: { x: 48, y: 220 }, end: { x: 368, y: 220 }, thickness: 0.8 });
  fields.createTextField("CARDHOLDER SIGNATURE").addToPage(page, { x: 48, y: 160, width: 240, height: 20, borderWidth: 0 });
  fields.createCheckBox("visa_es_:signature").addToPage(page, { x: 48, y: 120, width: 12, height: 12 });
  fields.updateFieldAppearances(font);
  return Buffer.from(await pdf.save());
}

async function identityNameChangePdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText("HORSE NAME CHANGE FORM", { x: 48, y: 748, size: 16, font: bold });
  const fields = pdf.getForm();
  const reg = fields.createTextField("REGISTRATION NUMBER");
  reg.setMaxLength(8);
  reg.addToPage(page, { x: 48, y: 700, width: 140, height: 18, borderWidth: 0 });
  const aqha = fields.createTextField("AQHA ID NUMBER");
  aqha.setMaxLength(7);
  aqha.addToPage(page, { x: 200, y: 700, width: 120, height: 18, borderWidth: 0 });
  fields.createTextField("DATE").addToPage(page, { x: 340, y: 700, width: 100, height: 18, borderWidth: 0 });
  fields.createTextField("1").addToPage(page, { x: 72, y: 660, width: 200, height: 18, borderWidth: 0 });
  fields.createTextField("Signature1_es_:signer:signature").addToPage(page, { x: 48, y: 220, width: 320, height: 22, borderWidth: 0 });
  page.drawLine({ start: { x: 48, y: 220 }, end: { x: 368, y: 220 }, thickness: 0.8 });
  fields.updateFieldAppearances(font);
  return Buffer.from(await pdf.save());
}

function localMdY(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${month}/${day}/${now.getFullYear()}`;
}

async function pdfFields(bytes: Buffer) {
  const pdf = await PDFDocument.load(bytes);
  const form = pdf.getForm();
  return {
    registration: form.getTextField("REGISTRATION NUMBER").getText() ?? "",
    aqhaId: form.getTextField("AQHA ID NUMBER").getText() ?? "",
    date: form.getTextField("DATE").getText() ?? "",
  };
}

async function aqhaCombCardPdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText("HORSE NAME CHANGE FORM", { x: 48, y: 748, size: 16, font: bold });
  const fields = pdf.getForm();
  fields.createTextField("Signature1_es_:signer:signature").addToPage(page, { x: 48, y: 220, width: 320, height: 22, borderWidth: 0 });
  page.drawLine({ start: { x: 48, y: 220 }, end: { x: 368, y: 220 }, thickness: 0.8 });
  const boxes: [string, number][] = [["undefined_4", 48], ["undefined_5", 90], ["CARD NUMBER", 132], ["undefined_6", 174]];
  for (const [name, x] of boxes) {
    const field = fields.createTextField(name);
    field.setMaxLength(4);
    field.enableCombing();
    field.addToPage(page, { x, y: 120, width: 36, height: 16, borderWidth: 0 });
  }
  const exp = fields.createTextField("EXP DATE MMYY");
  exp.setMaxLength(4);
  exp.enableCombing();
  exp.addToPage(page, { x: 220, y: 120, width: 40, height: 16, borderWidth: 0 });
  fields.createTextField("CARDHOLDER NAME").addToPage(page, { x: 48, y: 90, width: 200, height: 16, borderWidth: 0 });
  fields.createCheckBox("visa_es_:signature").addToPage(page, { x: 48, y: 60, width: 12, height: 12 });
  fields.updateFieldAppearances(font);
  return Buffer.from(await pdf.save());
}

async function openHorse(page: Page) {
  await page.goto(`/community/horses/${QH}`);
  await expect(page.getByRole("heading", { name: "Bugs Money June", exact: true })).toBeVisible({ timeout: 20_000 });
  const papers = page.getByRole("button", { name: "Registration & papers" });
  if ((await papers.getAttribute("aria-expanded")) !== "true") await papers.click();
  const forms = page.getByRole("button", { name: "Registry forms", exact: true });
  if ((await forms.getAttribute("aria-expanded")) !== "true") await forms.click();
}

async function fillUntilPayment(page: Page) {
  await page.getByRole("button", { name: /Horse Name Change Form/ }).click();
  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();
  await expect(page.getByRole("heading", { name: "Who owns this horse?" })).toBeVisible();
  await expect(page.getByText("One signature is enough.")).toBeVisible();
  await expect(page.getByLabel("Owner 1")).toHaveValue("Ann Archer");
  await expect(page.getByLabel("Owner 2")).toHaveValue("Ben Bishop");
  await page.getByRole("button", { name: "Add another owner" }).click();
  await page.getByLabel("Owner 3").fill("Cam Cole");
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "New name choices" })).toBeVisible();
  await page.getByLabel("Name Choice 1").fill("June Bug");
  await page.getByLabel("Name Choice 2").fill("Money June");
  await page.getByLabel("Name Choice 3").fill("Bugsy");
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("radio", { name: "Regular" }).click();
  await expect(page.getByRole("heading", { name: "How will you pay?" })).toBeVisible();
}

async function signWithSaved(page: Page) {
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.getByText("One signature is enough.")).toBeVisible();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".fw-sign-spot")).toHaveCount(2, { timeout: 20_000 });
  await expect(page.locator(".fw-sign-spot span").filter({ hasText: /^Owner/ })).toBeVisible();
  await expect(page.locator(".fw-sign-spot span").filter({ hasText: /^Cardholder/ })).toBeVisible();
  await expect(page.locator(".fw-sign-spot")).toHaveCount(2);
  await page.getByRole("button", { name: "Sign with saved signature" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true })).toBeVisible();
}

test("saved signature, multiple owners, and one required signature", async ({ page }) => {
  test.setTimeout(120_000);
  const pdf = await nameChangePdf();
  const prefills: { owners?: { name: string }[]; applySignature?: boolean; paymentMethod?: string }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") {
      return route.fulfill({ json: { signature: { method: "typed", typedName: "Ann Archer", pngBase64: null, updatedAt: "2026-12-26T00:00:00.000Z" } } });
    }
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (request.method() === "POST" && path.endsWith("/prefill")) {
      prefills.push(request.postDataJSON() as { owners?: { name: string }[]; applySignature?: boolean; paymentMethod?: string });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await fillUntilPayment(page);
  await page.getByRole("button", { name: /Bill my general account/ }).click();
  await expect(page.getByText("Saved signature: Ann Archer.")).toBeVisible();
  await signWithSaved(page);
  const signed = prefills.find((body) => body.applySignature);
  expect(signed?.owners?.map((owner) => owner.name)).toEqual(["Ann Archer", "Ben Bishop", "Cam Cole"]);
  expect(signed?.applySignature).toBe(true);
});

test("card and general account payment options stay request-only", async ({ page }) => {
  test.setTimeout(120_000);
  const pdf = await nameChangePdf();
  const prefills: { paymentMethod?: string; card?: { number?: string } }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") return route.fulfill({ json: { signature: null } });
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (request.method() === "POST" && path.endsWith("/prefill")) {
      prefills.push(request.postDataJSON() as { paymentMethod?: string; card?: { number?: string } });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openHorse(page);
  await fillUntilPayment(page);
  await expect(page.getByRole("button", { name: /Bill my general account/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Bill my AQHA account/ })).toBeVisible();
  await page.getByLabel("Name on card").fill("Ann Archer");
  await page.getByLabel("Card number").fill("4111111111111111");
  await page.getByLabel("Expiry").fill("1229");
  await page.getByLabel("Billing ZIP").fill("79101");
  await page.getByRole("button", { name: "Use this card on the PDF" }).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect.poll(() => prefills.some((body) => body.paymentMethod === "card" && body.card?.number === "4111111111111111")).toBe(true);
  const stored = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
  expect(stored.includes("4111111111111111")).toBe(false);
});

test("print-to-mail shows REG118 and the 10 MB email cap", async ({ page }) => {
  test.setTimeout(120_000);
  const pdf = await nameChangePdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 5,
      speed: "regular",
      payment: "general_account",
      answers: {},
      proposedNames: ["June Bug", "Money June", "Bugsy"],
      owners: [{ name: "Ann Archer" }, { name: "Ben Bishop" }],
      ir: false,
    }));
  }, QH);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") {
      return route.fulfill({ json: { signature: { method: "typed", typedName: "Ann Archer", pngBase64: null, updatedAt: "2026-12-26T00:00:00.000Z" } } });
    }
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (route.request().method() === "POST" && path.endsWith("/prefill")) return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await signWithSaved(page);
  await page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Print to mail or email AQHA" })).toBeVisible();
  await expect(page.getByText("AQHA, P.O. Box 200, Amarillo, TX 79168")).toBeVisible();
  await expect(page.getByText("American Quarter Horse Association, 1600 Quarter Horse Dr., Amarillo, TX 79104")).toBeVisible();
  await expect(page.getByText(/REG118/)).toBeVisible();
  await expect(page.getByText("AQHA accepts email attachments totaling 10 MB or smaller.")).toBeVisible();
  await expect(page.getByText(/Reply-To and CC/)).toBeVisible();
});

test("email to AQHA shows sending, error with retry, success, and 10 MB failure", async ({ page }) => {
  test.setTimeout(150_000);
  const pdf = await nameChangePdf();
  const emails: unknown[] = [];
  let emailMode: "fail" | "too_large" | "ok" = "fail";
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 5,
      speed: "regular",
      payment: "general_account",
      answers: {},
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }, { name: "Ben Bishop" }],
      ir: false,
    }));
  }, QH);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") {
      return route.fulfill({ json: { signature: { method: "typed", typedName: "Ann Archer", pngBase64: null, updatedAt: "2026-12-26T00:00:00.000Z" } } });
    }
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (request.method() === "POST" && path.endsWith("/prefill")) return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    if (request.method() === "POST" && path.endsWith("/email-aqha")) {
      emails.push(request.postDataJSON());
      if (emailMode === "fail") {
        emailMode = "too_large";
        return route.fulfill({ status: 503, json: { error: "AQHA's mail provider refused the message. Try again.", code: "email_failed", retry: true } });
      }
      if (emailMode === "too_large") {
        emailMode = "ok";
        return route.fulfill({ status: 413, json: { error: "AQHA accepts registration email attachments totaling 10 MB or smaller.", code: "attachment_too_large", retry: true } });
      }
      return route.fulfill({
        json: {
          ok: true,
          emailedTo: "registration@aqha.org",
          cc: "ann@example.test",
          replyTo: "ann@example.test",
          filename: "aqha_horse_name_change-Bugs_Money_June.pdf",
          sentAt: "2026-12-26T00:00:00.000Z",
          savedToHorse: true,
          savedCopy: { id: "44444444-4444-4444-8444-444444444444", kind: "registration", label: "Submitted HORSE NAME CHANGE FORM" },
          filing: { status: "submitted", method: "email" },
        },
      });
    }
    if (request.method() === "POST" && path.endsWith("/status")) return route.fulfill({ json: { filing: { status: "submitted", method: "email" } } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await signWithSaved(page);
  await page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Email to AQHA" }).click();
  await expect(page.getByRole("alert")).toContainText("AQHA's mail provider refused the message. Try again.");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("alert")).toContainText("AQHA accepts registration email attachments totaling 10 MB or smaller.");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Sent to AQHA" })).toBeVisible();
  await expect(page.getByText("A copy was saved to Bugs Money June's record.")).toBeVisible();
  await expect(page.getByText("ann@example.test").first()).toBeVisible();
  expect(emails).toHaveLength(3);
});

test("returned papers upload stores the processed file on the horse", async ({ page }) => {
  test.setTimeout(120_000);
  const papersPosted: { name: string; type: string }[] = [];
  const returnedPapers: { id: string; kind: string; label: string; file: { name: string; type: string; size: number } }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true, registryFilings: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({
        json: {
          breed: "Quarter Horse",
          registry: "AQHA",
          groups: [{ category: "name", documents: [{ ...form, filing: { status: returnedPapers.length ? "accepted" : "submitted", method: "email", papersReceivedAt: returnedPapers.length ? "2026-12-26T01:00:00.000Z" : null } }] }],
        },
      });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === `/api/horse-papers/${QH}` && request.method() === "GET") return route.fulfill({ json: { papers: returnedPapers, role: "lead" } });
    if (request.method() === "POST" && path.endsWith("/papers")) {
      papersPosted.push({ name: url.searchParams.get("name") || "", type: request.headers()["content-type"] || "" });
      returnedPapers.push({
        id: "55555555-5555-4555-8555-555555555555",
        kind: "registration",
        label: "HORSE NAME CHANGE FORM papers",
        file: { name: url.searchParams.get("name") || "returned.pdf", type: "application/pdf", size: 12 },
      });
      return route.fulfill({
        status: 201,
        json: { paper: returnedPapers[0], filing: { status: "accepted", papersReceivedAt: "2026-12-26T01:00:00.000Z" } },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await expect(page.getByRole("heading", { name: "Returned papers" })).toBeVisible();
  await page.getByLabel("Upload or snap returned papers for Horse Name Change Form").setInputFiles({
    name: "returned.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test"),
  });
  await expect(page.getByText("HORSE NAME CHANGE FORM papers")).toBeVisible();
  expect(papersPosted[0]?.name).toBe("returned.pdf");
  expect(papersPosted[0]?.type).toContain("application/pdf");
});

test("saved signature routes stay quiet when the migration is pending", async ({ page }) => {
  const pdf = await nameChangePdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 5,
      speed: "regular",
      payment: "general_account",
      answers: {},
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }],
      ir: false,
    }));
  }, QH);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") {
      return route.fulfill({ status: 503, json: { error: "Saved signatures are not available until the registry signature migration is applied.", code: "schema_pending" } });
    }
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (route.request().method() === "POST" && path.endsWith("/prefill")) return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.getByText("Saved signatures will be available after the next Stayblz update.")).toBeVisible();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Sign all my spots" })).toBeVisible();
  await page.getByLabel("Type my name").fill("Ann Archer");
  await page.getByRole("button", { name: "Save signature" }).click();
  await expect(page.getByText("Saved signatures will be available after the next Stayblz update.")).toBeVisible();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible();
  await expect(page.getByText("Preparing the form…")).toHaveCount(0);
});

test("Use this card on the PDF with iOS AutoFill formatting and 2 owners reaches a rendered Step 9", async ({ page }) => {
  test.setTimeout(120_000);
  const pdf = await aqhaCombCardPdf();
  const prefills: { paymentMethod?: string; card?: { number?: string; exp?: string }; owners?: { name: string }[] }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", email: "ann@example.test", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") return route.fulfill({ json: { signature: null } });
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (request.method() === "POST" && path.endsWith("/prefill")) {
      prefills.push(request.postDataJSON() as { paymentMethod?: string; card?: { number?: string; exp?: string }; owners?: { name: string }[] });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.getByRole("button", { name: /Horse Name Change Form/ }).click();
  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();
  await expect(page.getByLabel("Owner 1")).toHaveValue("Ann Archer");
  await expect(page.getByLabel("Owner 2")).toHaveValue("Ben Bishop");
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Name Choice 1").fill("June Bug");
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("radio", { name: "Regular" }).click();
  await expect(page.getByRole("heading", { name: "How will you pay?" })).toBeVisible();
  await page.getByLabel("Name on card").fill("Ann Archer");
  await page.getByLabel("Card number").fill("4111 1111 1111 1111");
  await page.getByLabel("Expiry").fill("12 / 2029");
  await page.getByLabel("Billing ZIP").fill("79101");
  await page.getByRole("button", { name: "Use this card on the PDF" }).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.getByText("Preparing the form…")).toHaveCount(0, { timeout: 20_000 });
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".fw-sign-spot")).toHaveCount(1, { timeout: 20_000 });
  await expect(page.getByText("0 of 0 signed")).toHaveCount(0);
  await expect(page.getByText("0 of 1 signed")).toBeVisible();
  await expect.poll(() => prefills.some((body) => body.paymentMethod === "card" && body.card?.number === "4111111111111111" && body.card?.exp === "1229")).toBe(true);
  expect(prefills.find((body) => body.paymentMethod === "card")?.owners?.map((owner) => owner.name)).toEqual(["Ann Archer", "Ben Bishop"]);
});

test("Step 9 prep failure shows Retry instead of an infinite shimmer", async ({ page }) => {
  test.setTimeout(90_000);
  const pdf = await aqhaCombCardPdf();
  let fail = true;
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 5,
      speed: "regular",
      payment: "card",
      answers: {},
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }, { name: "Ben Bishop" }],
      ir: false,
    }));
  }, QH);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", email: "ann@example.test", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") return route.fulfill({ json: { signature: null } });
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (route.request().method() === "POST" && path.endsWith("/prefill")) {
      if (fail) return route.fulfill({ status: 500, json: { error: "The form could not be prepared. Try again, or print and sign in ink." } });
      return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("The form could not be prepared.");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print and sign in ink" })).toBeEnabled();
  await expect(page.getByText("Preparing the form…")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".fw-sign-spot")).toHaveCount(1);
});

test("Step 9 prep timeout clears the shimmer and keeps print-and-ink available", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 5,
      speed: "regular",
      payment: "general_account",
      answers: {},
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }, { name: "Ben Bishop" }],
      ir: false,
    }));
  }, QH);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") return route.fulfill({ json: { signature: null } });
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (route.request().method() === "POST" && path.endsWith("/prefill")) {
      await new Promise(() => undefined);
      return;
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.getByText("Preparing the form…")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("taking too long", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print and sign in ink" })).toBeEnabled();
  await expect(page.getByText("Preparing the form…")).toHaveCount(0);
});

test("ink-sign Step 10 labels the download and shows the Reply-To email", async ({ page }) => {
  test.setTimeout(120_000);
  const pdf = await aqhaCombCardPdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 5,
      speed: "regular",
      payment: "general_account",
      answers: { "Owner email": "owner@example.test" },
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }, { name: "Ben Bishop" }],
      ir: false,
    }));
  }, QH);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", email: "ann@example.test", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [form] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") return route.fulfill({ json: { signature: null } });
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (route.request().method() === "POST" && path.endsWith("/prefill")) return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Print and sign in ink" }).click();
  await downloadPromise;
  await expect(page.getByRole("heading", { name: "Print to mail or email AQHA" })).toBeVisible();
  await expect(page.getByText("Form to print & sign")).toBeVisible();
  await expect(page.getByText("Signed form")).toHaveCount(0);
  await expect(page.getByText("Signature").locator("..").getByText("Owner")).toBeVisible();
  await expect(page.getByText("owner@example.test").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Email to AQHA" })).toBeVisible();
});

const identityForm = {
  ...form,
  prefill: {
    total: 10,
    filled: 6,
    missing: [
      "New name choice(s) (max 20 characters and spaces, in order of preference)",
      "Registration number",
      "AQHA ID number",
    ],
  },
};

const horseWithoutPapers = { ...horse, registrationNumber: "" };

async function mockIdentityFiling(page: Page, pdf: Buffer, prefills: Record<string, unknown>[] = []) {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "ann", displayName: "Ann Archer", email: "ann@example.test", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse: horseWithoutPapers } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "name", documents: [identityForm] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path === "/api/registry-documents/signature") {
      return route.fulfill({ json: { signature: { method: "typed", typedName: "Ann Archer", pngBase64: null, updatedAt: "2026-12-26T00:00:00.000Z" } } });
    }
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (request.method() === "POST" && path.endsWith("/prefill")) {
      prefills.push(request.postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

test("Steps 4 and 5 write Registration Number and AQHA ID onto the Step 9 PDF", async ({ page }) => {
  test.setTimeout(120_000);
  const pdf = await identityNameChangePdf();
  const prefills: Record<string, unknown>[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockIdentityFiling(page, pdf, prefills);
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.getByRole("button", { name: /Horse Name Change Form/ }).click();
  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeVisible();
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Name Choice 1").fill("June Bug");
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Registration number" })).toBeVisible();
  await page.getByLabel("Registration number").fill("6123456");
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "AQHA ID number" })).toBeVisible();
  await page.getByLabel("AQHA ID number").fill("1234567");
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("radio", { name: "Regular" }).click();
  await page.getByRole("button", { name: /Bill my general account/ }).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => {
    const body = prefills.at(-1) as { answers?: Record<string, string> } | undefined;
    return body?.answers?.["horse.registration_number"] === "6123456" && body?.answers?.["owner.member_id"] === "1234567";
  }).toBe(true);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Print and sign in ink" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  const { readFileSync } = await import("node:fs");
  const fields = await pdfFields(readFileSync(path!));
  expect(fields.registration).toBe("6123456");
  expect(fields.aqhaId).toBe("1234567");
  expect(fields.date).toBe(localMdY());
  expect(fields.date).not.toBe("");
});

test("PDF date uses the local calendar day rather than UTC", async ({ page }) => {
  test.setTimeout(90_000);
  const pdf = await identityNameChangePdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 7,
      speed: "regular",
      payment: "general_account",
      answers: { "Registration number": "6123456", "AQHA ID number": "1234567" },
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }],
      ir: false,
    }));
  }, QH);
  await mockIdentityFiling(page, pdf);
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Print and sign in ink" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  const { readFileSync } = await import("node:fs");
  const fields = await pdfFields(readFileSync(path!));
  expect(fields.date).toBe(localMdY());
  const utc = new Date().toISOString().slice(0, 10);
  const [year, month, day] = utc.split("-");
  if (`${month}/${day}/${year}` !== localMdY()) {
    expect(fields.date).not.toBe(`${month}/${day}/${year}`);
  }
});

test("reloading Step 10 without card or signature shows a recovery prompt", async ({ page }) => {
  test.setTimeout(90_000);
  const pdf = await identityNameChangePdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 8,
      speed: "regular",
      payment: "card",
      answers: { "Registration number": "6123456", "AQHA ID number": "1234567" },
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }],
      ir: false,
    }));
  }, QH);
  await mockIdentityFiling(page, pdf);
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.getByRole("heading", { name: "Print to mail or email AQHA" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("reloaded");
  await expect(page.getByRole("button", { name: "Print or download the signed PDF" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Email to AQHA" })).toBeDisabled();
  await page.getByRole("button", { name: "Return to payment" }).click();
  await expect(page.getByRole("heading", { name: "How will you pay?" })).toBeVisible();
});

test("reloading Step 10 without a signature returns the owner to Sign", async ({ page }) => {
  test.setTimeout(90_000);
  const pdf = await identityNameChangePdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 8,
      speed: "regular",
      payment: "general_account",
      answers: { "Registration number": "6123456", "AQHA ID number": "1234567" },
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }],
      ir: false,
    }));
  }, QH);
  await mockIdentityFiling(page, pdf);
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.getByRole("alert")).toContainText("signature is no longer on this device");
  await expect(page.getByRole("button", { name: "Print or download the signed PDF" })).toBeDisabled();
  await page.getByRole("button", { name: "Return to sign" }).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
});

test("at 390x844 the Owner signature chip stays above the sticky Continue bar", async ({ page }) => {
  test.setTimeout(120_000);
  const pdf = await identityNameChangePdf();
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_horse_name_change`, JSON.stringify({
      index: 7,
      speed: "regular",
      payment: "general_account",
      answers: { "Registration number": "6123456", "AQHA ID number": "1234567" },
      proposedNames: ["June Bug", "", ""],
      owners: [{ name: "Ann Archer" }],
      ir: false,
    }));
  }, QH);
  await mockIdentityFiling(page, pdf);
  await page.setViewportSize({ width: 390, height: 844 });
  await openHorse(page);
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Sign with saved signature" }).click();
  const chip = page.locator(".fw-role-chip").filter({ hasText: /^Owner$/ });
  await expect(chip).toBeVisible();
  await page.locator(".fw-sign-scroll").evaluate((node) => { node.scrollTop = node.scrollHeight; });
  const dock = page.locator(".fw-sign > .fw-dock");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true })).toBeVisible();
  await expect(chip).toBeVisible();
  const chipBox = await chip.boundingBox();
  const dockBox = await dock.boundingBox();
  expect(chipBox).toBeTruthy();
  expect(dockBox).toBeTruthy();
  expect(chipBox!.y + chipBox!.height).toBeLessThanOrEqual(dockBox!.y + 1);
  expect(chipBox!.y).toBeGreaterThanOrEqual(0);
  expect(chipBox!.y + chipBox!.height).toBeLessThanOrEqual(844);
});
