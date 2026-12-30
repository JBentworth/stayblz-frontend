import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

async function scribbleSignature(page: Page) {
  const canvas = page.getByLabel("Draw your signature");
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  if (!box) return;
  await page.mouse.move(box.x + 20, box.y + 80);
  await page.mouse.down();
  for (let i = 1; i <= 24; i += 1) {
    const x = box.x + 20 + (i * (box.width - 40)) / 24;
    const y = box.y + 80 + Math.sin(i / 2) * 36;
    await page.mouse.move(x, y, { steps: 4 });
  }
  await page.mouse.up();
}

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

test("stallion e-sign on a 3x phone exports a compact PNG and saves the drawn signature", async ({ page }) => {
  test.setTimeout(60_000);
  await signIn(page);
  await page.goto("/challenge/nominate?role=stallion");
  await expect(page.getByRole("heading", { name: "Enroll a stallion" })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Stallion name").fill("First Moonflash");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Participant state").selectOption("OK");
  await page.getByLabel("I accept the official Stayblz Racing Challenge rules (2026-v1)").check();
  await page.getByRole("button", { name: "Continue to e-sign" }).click();
  await expect(page.getByRole("heading", { name: "E-sign the stallion enrollment agreement" })).toBeVisible();
  await expect(page.getByText("4. E-sign")).toBeVisible();

  const canvas = page.getByLabel("Draw your signature");
  const pad = await canvas.evaluate((node) => ({
    width: node.width,
    height: node.height,
    dpr: window.devicePixelRatio,
  }));
  expect(pad.dpr).toBe(3);
  expect(pad.width).toBeGreaterThan(700);
  expect(pad.height).toBeGreaterThan(300);

  await scribbleSignature(page);

  const exported = await canvas.evaluate(async (node) => {
    const raw = node.toDataURL("image/png");
    const mod = await import("/src/challenge/signatureExport.ts");
    const compact = mod.exportDrawnSignaturePng(node);
    return { rawChars: raw.length, compact };
  });
  expect(exported.rawChars).toBeGreaterThan(32 * 1024);
  expect(exported.compact).toMatch(/^data:image\/png;base64,/);
  expect(exported.compact.length).toBeLessThan(24_000);

  const png = Buffer.from(exported.compact.split(",")[1] ?? "", "base64");
  expect(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBeTruthy();
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect(width).toBeLessThanOrEqual(600);
  expect(height).toBeLessThanOrEqual(200);

  const body = JSON.stringify({
    documentType: "stallion_enrollment",
    documentVersion: "2026-v1",
    signerLegalName: "Jason Berry",
    method: "drawn",
    signaturePng: exported.compact,
    typedName: "",
    esignConsent: true,
    esignConsentAt: "2026-12-25T12:00:00.000Z",
  });
  expect(body.length).toBeLessThan(32 * 1024);

  await page.getByLabel("Signer legal name").fill("Jason Berry");
  await page.getByLabel(/ESIGN Act and UETA/).check();
  await page.getByRole("button", { name: "Sign document" }).click();
  const receipt = page.getByLabel("Signed confirmation receipt");
  await expect(receipt).toBeVisible();
  await expect(receipt).toContainText("Jason Berry");
  await expect(receipt).toContainText("Drawn signature");
  await expect(page.getByText("That's too much to send at once")).toHaveCount(0);
  await page.getByRole("button", { name: "Submit nomination" }).click();
  await expect(page.getByRole("heading", { name: "Checkout" })).toBeVisible();
});
