import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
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

async function drawSignature(page: Page) {
  const canvas = page.getByLabel("Draw your signature");
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  if (!box) return;
  await page.mouse.move(box.x + 24, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 70);
  await page.mouse.move(box.x + 150, box.y + 36);
  await page.mouse.up();
}

test("challenge screens show the Founding 50 Wave", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByText("42 / 50", { exact: true })).toBeVisible();
  await expect(page.getByText("42 / 50 Founding Slots Claimed").first()).toBeVisible();
  await expect(page.locator(".sq-slot-bar").first()).toBeVisible();
  await page.goto("/challenge/nominate");
  await expect(page.getByText("Founding 50 Wave (42 / 50 Founding Slots Claimed)")).toBeVisible();
  await expect(page.getByText("0 Early Founding slots left")).toBeVisible();
});

test("native e-sign pad validates consent and accepts typed and drawn signatures", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/nominate");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Moonflash Jewel/ }).click();
  await page.getByLabel("No papers yet — pending registration").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Participant state").selectOption("OK");
  await page.getByLabel("I accept the official Stayblz Racing Challenge rules (2026-v1)").check();
  await page.getByRole("button", { name: "Continue to e-sign" }).click();
  await expect(page.getByRole("heading", { name: "E-sign the nomination agreement" })).toBeVisible();
  await page.getByRole("button", { name: "Sign document" }).click();
  await expect(page.getByText("Enter the signer’s legal name.")).toBeVisible();
  await page.getByLabel("Signer legal name").fill("Jason Berry");
  await page.getByRole("button", { name: "Sign document" }).click();
  await expect(page.getByText("Confirm ESIGN/UETA consent before signing.")).toBeVisible();
  await page.getByLabel(/ESIGN Act and UETA/).check();
  await page.getByRole("button", { name: "Type signature" }).click();
  await page.getByLabel("Type legal name").fill("Jason Berry");
  await expect(page.getByLabel("Typed signature preview")).toHaveText("Jason Berry");
  await page.getByRole("button", { name: "Draw signature" }).click();
  await drawSignature(page);
  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("button", { name: "Sign document" }).click();
  await expect(page.getByText("Draw your signature, or switch to Type signature.")).toBeVisible();
  await drawSignature(page);
  await page.getByRole("button", { name: "Sign document" }).click();
  const receipt = page.getByLabel("Signed confirmation receipt");
  await expect(receipt).toBeVisible();
  await expect(receipt).toContainText("Jason Berry");
  await expect(receipt).toContainText("Drawn signature");
  await expect(receipt).toContainText("Document version 2026-v1");
  await expect(receipt).toContainText("Document hash");
});

test("payout readiness checklist and W-9 submission hold awards until review", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/payouts");
  const readiness = page.getByRole("region", { name: "Payout Readiness and W-9 Tax Form" });
  await expect(page.getByRole("list", { name: "Payout Readiness" })).toBeVisible();
  await expect(readiness.getByRole("heading", { name: "Payout Readiness & W-9 Tax Form" })).toBeVisible();
  await expect(page.getByText("Ownership verified", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Payout Readiness" }).getByText("W-9 on file", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Payout Readiness" }).getByText("Challenge payout onboarding", { exact: true })).toBeVisible();
  await expect(page.getByText("Held · W-9 required").first()).toBeVisible();
  await expect(readiness.getByLabel("Last 4 digits of SSN or EIN")).toBeVisible();
  await expect(readiness.getByLabel(/social security|full ssn|full ein/i)).toHaveCount(0);
  await readiness.getByLabel("Legal name", { exact: true }).fill("Jason Berry");
  await readiness.getByLabel("Tax classification").selectOption("individual");
  await readiness.getByLabel("Address line 1").fill("100 Main Street");
  await readiness.getByLabel("City").fill("Ada");
  await readiness.locator("label").filter({ hasText: /^State/ }).locator("select").selectOption("OK");
  await readiness.getByLabel("ZIP code").fill("74820");
  await readiness.getByLabel("TIN type").selectOption("ssn");
  await readiness.getByLabel("Last 4 digits of SSN or EIN").evaluate((node, value) => {
    const input = node as HTMLInputElement;
    const data = new DataTransfer();
    data.setData("text", value);
    input.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
  }, "123-45-6789");
  await expect(readiness.getByLabel("Last 4 digits of SSN or EIN")).toHaveValue("***-**-6789");
  await readiness.getByLabel("Signer legal name").fill("Jason Berry");
  await readiness.getByRole("button", { name: "Type signature" }).click();
  await readiness.getByLabel("Type legal name").fill("Jason Berry");
  await readiness.getByLabel(/ESIGN Act and UETA/).check();
  await readiness.getByRole("button", { name: "Sign document" }).click();
  await expect(readiness.getByLabel("Signed confirmation receipt")).toBeVisible();
  await readiness.getByRole("button", { name: "Submit W-9" }).click();
  await expect(readiness.getByText(/pending review/)).toBeVisible();
  await expect(readiness.getByText("SSN last 4 6789")).toBeVisible();
  await expect(page.getByText("Held · W-9 required").first()).toBeVisible();

  await page.getByRole("button", { name: "Show admin review" }).click();
  const queue = page.getByRole("region", { name: "Admin W-9 review" });
  await expect(queue).toBeVisible();
  const card = queue.locator(".sq-verify-card", { hasText: "Jason Berry" });
  await card.getByLabel("Audit notes").fill("Last four matches the signed W-9 certification.");
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(queue.getByText("Jason Berry")).toHaveCount(0);
  await queue.getByRole("button", { name: "Verified" }).click();
  await expect(queue.getByText("Jason Berry")).toBeVisible();
});

async function fillCompleteW9(page: Page, classification: "individual" | "llc" = "individual") {
  const readiness = page.getByRole("region", { name: "Payout Readiness and W-9 Tax Form" });
  await readiness.getByLabel("Legal name", { exact: true }).fill("Jason Berry");
  await readiness.getByLabel("Tax classification").selectOption(classification);
  if (classification === "llc") await readiness.getByLabel("LLC tax class").selectOption("c_corp");
  await readiness.getByLabel("Address line 1").fill("100 Main Street");
  await readiness.getByLabel("City").fill("Ada");
  await readiness.locator("label").filter({ hasText: /^State/ }).locator("select").selectOption("OK");
  await readiness.getByLabel("ZIP code").fill("74820");
  await readiness.getByLabel("TIN type").selectOption("ssn");
  await readiness.getByLabel("Last 4 digits of SSN or EIN").fill("6789");
}

async function signW9(page: Page) {
  const readiness = page.getByRole("region", { name: "Payout Readiness and W-9 Tax Form" });
  await readiness.getByLabel("Signer legal name").fill("Jason Berry");
  await readiness.getByRole("button", { name: "Type signature" }).click();
  await readiness.getByLabel("Type legal name").fill("Jason Berry");
  await readiness.getByLabel(/ESIGN Act and UETA/).check();
  await readiness.getByRole("button", { name: "Sign document" }).click();
  await expect(readiness.getByLabel("Signed confirmation receipt")).toBeVisible();
}

test("LLC W-9 submit stores the backend C corporation class", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/payouts");
  const readiness = page.getByRole("region", { name: "Payout Readiness and W-9 Tax Form" });
  await fillCompleteW9(page, "llc");
  await signW9(page);
  await readiness.getByRole("button", { name: "Submit W-9" }).click();
  await expect(readiness.getByText(/pending review/)).toBeVisible();
  await page.getByRole("button", { name: "Show admin review" }).click();
  const queue = page.getByRole("region", { name: "Admin W-9 review" });
  await expect(queue.getByText("Jason Berry")).toBeVisible();
  await expect(queue.getByText(/LLC/)).toBeVisible();
});

test("rejected W-9 requires a new signature before resubmit", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/payouts");
  const readiness = page.getByRole("region", { name: "Payout Readiness and W-9 Tax Form" });
  await fillCompleteW9(page);
  await signW9(page);
  await readiness.getByRole("button", { name: "Submit W-9" }).click();
  await expect(readiness.getByText(/pending review/)).toBeVisible();
  await page.getByRole("button", { name: "Show admin review" }).click();
  const queue = page.getByRole("region", { name: "Admin W-9 review" });
  const card = queue.locator(".sq-verify-card", { hasText: "Jason Berry" });
  await card.getByLabel("Audit notes").fill("Name does not match the signed certification.");
  await card.getByRole("button", { name: "Reject" }).click();
  await expect(queue.getByText("Jason Berry")).toHaveCount(0);
  await page.getByRole("button", { name: "Hide admin review" }).click();
  await expect(readiness.getByText("This W-9 was rejected.")).toBeVisible();
  await expect(readiness.getByLabel("Signed confirmation receipt")).toHaveCount(0);
  await fillCompleteW9(page);
  await readiness.getByRole("button", { name: "Submit W-9" }).click();
  await expect(readiness.getByText("Sign the W-9 certification before submitting.")).toBeVisible();
  await signW9(page);
  await readiness.getByRole("button", { name: "Submit W-9" }).click();
  await expect(readiness.getByText(/pending review/)).toBeVisible();
});

test("W-9 sign waits for a complete form and lists every validation error", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/payouts");
  const readiness = page.getByRole("region", { name: "Payout Readiness and W-9 Tax Form" });
  await readiness.getByLabel("Signer legal name").fill("Jason Berry");
  await readiness.getByRole("button", { name: "Type signature" }).click();
  await readiness.getByLabel("Type legal name").fill("Jason Berry");
  await readiness.getByLabel(/ESIGN Act and UETA/).check();
  await readiness.getByRole("button", { name: "Sign document" }).click();
  await expect(readiness.getByText("Enter the legal name shown on the W-9.")).toBeVisible();
  await expect(readiness.getByText("Choose a tax classification.")).toBeVisible();
  await expect(readiness.getByText("Enter the address line.")).toBeVisible();
  await expect(readiness.getByLabel("Signed confirmation receipt")).toHaveCount(0);
});

test("W-9 readiness pills stay fully visible at 390", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout Readiness & W-9 Tax Form" })).toBeVisible();
  const pills = page.locator(".sq-pill");
  const count = await pills.count();
  expect(count).toBeGreaterThan(3);
  for (let index = 0; index < count; index += 1) {
    const pill = pills.nth(index);
    const overflow = await pill.evaluate((node) => ({ scroll: node.scrollWidth, client: node.clientWidth }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client + 1);
  }
});
