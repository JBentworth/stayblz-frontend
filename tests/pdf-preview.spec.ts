import { expect, test } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";

async function samplePdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([420, 560]);
  const form = pdf.getForm();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const color = form.createTextField("Color of Horse");
  color.addToPage(page, { x: 40, y: 480, width: 220, height: 22 });
  color.setText("Black");
  const chip = form.createTextField("Microchip");
  chip.addToPage(page, { x: 40, y: 430, width: 220, height: 22 });
  const signature = form.createTextField("Owner signature");
  signature.addToPage(page, { x: 40, y: 360, width: 220, height: 22 });
  signature.setText("Not for Stayblz");
  const rush = form.createCheckBox("100 RUSH FEE for expedited service");
  rush.addToPage(page, { x: 40, y: 300, width: 18, height: 18 });
  rush.check();
  const certificate = form.createTextField("Breeder certificate number");
  certificate.addToPage(page, { x: 40, y: 240, width: 220, height: 22 });
  certificate.setText("CERT-1");
  form.updateFieldAppearances(font);
  return Buffer.from(await pdf.save());
}

const horse = {
  id: QH,
  ownerId: ME,
  name: "Jes Golden",
  breed: "Quarter Horse",
  sex: "filly",
  foaledYear: 2025,
  color: "Black",
  sire: "Golden Boi",
  dam: "Jess Mas",
  status: "breeding",
  trainer: "",
  location: "",
  description: "",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  owned: false,
  registryDocumented: false,
  registrationNumber: "",
  ownershipStatus: "unverified",
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
};

const docs = {
  breed: "Quarter Horse",
  registry: "AQHA",
  groups: [
    {
      category: "registration",
      documents: [
        {
          key: "aqha_registration_application",
          title: "REGISTRATION APPLICATION",
          whoSigns: "The recorded owner signs.",
          notarizationRequired: false,
          submission: { methods: ["mail"], methodTypes: ["mail"], mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168" },
          fees: [],
          feeNote: null,
          prefill: { total: 4, filled: 2, missing: ["Microchip"] },
          filing: { status: "draft" },
        },
      ],
    },
  ],
};

test("a prefilled PDF opens for editing, then download and reset", async ({ page }) => {
  const pdf = await samplePdf();
  const statuses: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, aiMarkings: false, filingWizard: false } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) return route.fulfill({ json: docs });
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (request.method() === "POST" && path.endsWith("/prefill")) {
      return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    }
    if (request.method() === "POST" && path.endsWith("/status")) {
      const body = request.postDataJSON() as { status?: string };
      statuses.push(body.status ?? "");
      return route.fulfill({ json: { filing: { status: body.status, method: null, submittedOn: null, trackingNumber: null } } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const stamp = () => page.locator(".pdf-canvas").getAttribute("data-preview");

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${QH}`);
  await page.getByRole("button", { name: /Registration Application/ }).click();
  await page.getByRole("button", { name: "Download prefilled PDF" }).click();
  const dialog = page.getByRole("dialog", { name: "Registration Application" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Color" })).toHaveValue("Black");
  await expect(dialog.getByText("You fill this in").first()).toBeVisible();
  await expect(dialog.getByText("Sign/fill by hand")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Not selected" })).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.getByText("CERT-1")).toBeVisible();
  await expect(dialog.getByText("Your edits are on this copy only. Check every value before you sign.")).toBeVisible();
  await expect(dialog.locator("select, input[type='checkbox']")).toHaveCount(0);
  expect(statuses).toEqual([]);
  await expect(dialog.locator("canvas")).toBeVisible();
  const before = await stamp();
  expect(await overflow()).toBeLessThanOrEqual(1);
  await dialog.screenshot({ path: "/opt/cursor/artifacts/pdf-preview-1280.png" });

  await dialog.getByRole("textbox", { name: "Microchip" }).fill("981000004321");
  await expect.poll(stamp).not.toBe(before);
  await dialog.screenshot({ path: "/opt/cursor/artifacts/pdf-preview-edit-1280.png" });
  await dialog.getByRole("button", { name: "Reset to Stayblz values" }).click();
  await expect(dialog.getByRole("textbox", { name: "Microchip" })).toHaveValue("");

  await dialog.getByRole("button", { name: "Microchip" }).click();
  await expect(dialog.locator(".pdf-hot")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download PDF" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain(".pdf");
  expect(statuses).toEqual(["downloaded"]);

  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 });
    expect(await overflow()).toBeLessThanOrEqual(1);
    const add = await dialog.getByRole("button", { name: "Download PDF" }).boundingBox();
    expect(add?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.screenshot({ path: "/opt/cursor/artifacts/pdf-preview-390.png" });
  await dialog.getByRole("button", { name: "Edit fields" }).click();
  await dialog.locator(".pdf-fields").screenshot({ path: "/opt/cursor/artifacts/pdf-preview-390-fields.png" });
});
