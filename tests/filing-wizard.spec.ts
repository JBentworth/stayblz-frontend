import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { tapCount } from "../src/registry/filingWizardUtils";
import { signerOf } from "../src/registry/signSpots";

/** The profile keeps one File next control, in the identity slot. */
async function expandPapers(page: Page, row?: string) {
  const summary = page.getByRole("button", { name: "Registration & papers" });
  if ((await summary.getAttribute("aria-expanded")) !== "true") await summary.click();
  if (!row) return;
  const inner = page.getByRole("button", { name: row, exact: true });
  if ((await inner.getAttribute("aria-expanded")) !== "true") await inner.click();
}

function fileNext(page: Page) {
  return page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ });
}

function jcMessages(page: Page) {
  return page.locator(".jc-mail").getByRole("heading", { name: "Jockey Club messages" });
}

async function samplePdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawText("REGISTRATION APPLICATION", { x: 48, y: 748, size: 16, font: bold });
  page.drawText("1600 Quarter Horse Drive  ·  Amarillo, TX 79104  ·  registration@aqha.org", { x: 48, y: 728, size: 9, font });
  page.drawText("FOAL DETAILS", { x: 48, y: 696, size: 12, font: bold });
  page.drawText("Horse   Jes Golden          Color   Black", { x: 48, y: 674, size: 10, font });
  page.drawText("Sire    Golden Boi           Dam     Jess Mas", { x: 48, y: 656, size: 10, font });
  page.drawText("Foaled  2025                 Sex     Filly", { x: 48, y: 638, size: 10, font });
  page.drawText("SIGNATURES NEEDED", { x: 48, y: 600, size: 12, font: bold });
  const form = pdf.getForm();
  const lines: [number, string][] = [
    [500, "SIGNATURE of owner of Dam at time of foaling"],
    [400, "SIGNATURE of owner of Stallion at the time of breeding"],
    [300, "Buyer signature"],
  ];
  for (const [y, name] of lines) {
    page.drawLine({ start: { x: 48, y }, end: { x: 540, y }, thickness: 0.8 });
    const field = form.createTextField(name);
    field.addToPage(page, { x: 48, y, width: 492, height: 20, borderWidth: 0 });
  }
  page.drawText("Breeder's certificate stays with the stallion owner and the mare owner at breeding.", { x: 48, y: 280, size: 9, font });
  form.updateFieldAppearances(font);
  return Buffer.from(await pdf.save());
}

async function profileShot(page: import("@playwright/test").Page, path: string) {
  await page.addStyleTag({ content: ".cm-horse-page{position:static !important;inset:auto !important;height:auto !important;overflow:visible !important;background:var(--gx-bg,#f4f7f5) !important;}" });
  await page.screenshot({ path, fullPage: true });
}

async function showForm(page: import("@playwright/test").Page) {
  await page.locator(".fw-body").evaluate((node) => { node.scrollTop = 0; });
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function formFits(page: import("@playwright/test").Page) {
  await expect.poll(async () => page.evaluate(() => {
    const canvas = document.querySelector(".fw-sign-pages canvas") as HTMLCanvasElement | null;
    if (!canvas || canvas.width < 200) return "no-canvas";
    const box = canvas.getBoundingClientRect();
    const ratio = box.height / Math.max(box.width, 1);
    const sharp = canvas.width >= box.width * (window.devicePixelRatio || 1) * 0.9;
    let painted = false;
    try {
      const data = canvas.getContext("2d")?.getImageData(0, 0, Math.min(canvas.width, 160), Math.min(canvas.height, 120)).data;
      painted = !!data && [...data].some((value, index) => index % 4 !== 3 && value < 250);
    } catch (error) {
      return `tainted ${String(error)}`;
    }
    const inside = [...document.querySelectorAll(".fw-sign-spot")].filter((spot) => {
      const mark = spot.getBoundingClientRect();
      return mark.height > 2 && mark.top >= box.top - 8 && mark.bottom <= box.bottom + 8;
    }).length;
    if (box.width > 120 && ratio > 1.15 && ratio < 1.5 && sharp && painted && inside >= 3) return "ok";
    return `w=${Math.round(box.width)} h=${Math.round(box.height)} ratio=${ratio.toFixed(2)} bmp=${canvas.width}x${canvas.height} sharp=${sharp} painted=${painted} inside=${inside}`;
  }), { timeout: 20_000 }).toBe("ok");
}

async function settle(page: import("@playwright/test").Page) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".cm-horse-skel, .cm-sk-photo, .cm-sk-title, .cm-sk-line")).toHaveCount(0);
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      try { animation.finish(); } catch { /* A looping animation has no end. */ }
    }
  });
}

async function atWidths(page: import("@playwright/test").Page, shoot: (width: number) => Promise<void>) {
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : width === 768 ? 1024 : 900 });
    await page.waitForFunction((value) => window.innerWidth === value, width);
    await settle(page);
    await shoot(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";
const TB = "33333333-3333-4333-8333-333333333333";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAHgAAABQCAIAAABd+SbeAAAAqElEQVR4nO3QsQkAIADAMP+/1MnN3S8UaqAHlIy5ly40nh98EmjQrUCDbgUadCvQoFuBBt0KNOhWoEG3Ag26FWjQrUCDbgUadCvQoFuBBt0KNOhWoEG3Ag26FWjQrUCDbgUadCvQoFuBBt0KNOhWoEG3Ag26FWjQrUCDbgUadCvQoFuBBt0KNOhWoEG3Ag26FWjQrUCDbgUadCvQoFuBBt0KNOhWoEG3OmDOwpmCWOYHAAAAAElFTkSuQmCC", "base64");

const base = {
  ownerId: ME,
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

const jes = { ...base, id: QH, name: "Jes Golden", breed: "Quarter Horse", sex: "filly", color: "Black", foaledYear: 2025, sire: "Golden Boi", dam: "Jess Mas" };
const harbor = { ...base, id: TB, name: "Harbor Light", breed: "Thoroughbred", sex: "filly", color: "Bay", foaledYear: 2024, sire: "North Ledger", dam: "Quiet Ribbon", registrationNumber: "" };

const form = (key: string, title: string, category: string, extra: Record<string, unknown> = {}) => ({
  key,
  title,
  category,
  whoSigns: "The recorded owner signs.",
  notarizationRequired: false,
  submission: { methods: [{ type: "mail", address: "AQHA, P.O. Box 200, Amarillo, TX 79168" }], methodTypes: ["mail"], mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168" },
  fees: [],
  feeNote: null,
  rush: { amountUsd: 100, label: "$100 rush" },
  prefill: { total: 4, filled: 4, missing: [] },
  filing: { status: "draft" },
  ...extra,
});

test("AQHA registration wizard counts the taps and signs in ink", async ({ page }) => {
  test.setTimeout(180_000);
  const statuses: string[] = [];
  const pdf = await samplePdf();
  expect(signerOf("SIGNATURE of owner of Dam at time of foaling", "aqha_registration_application").owner).toBe(true);
  expect(signerOf("SIGNATURE of owner of Stallion at the time of breeding", "aqha_registration_application").owner).toBe(false);
  expect(signerOf("Buyer signature", "aqha_transfer_report").owner).toBe(false);
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", { configurable: true, value: () => Promise.resolve() });
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true, aiMarkings: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse: jes } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "registration", documents: [form("aqha_registration_application", "REGISTRATION APPLICATION", "registration")] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.endsWith("/markings") && request.method() === "GET") return route.fulfill({ json: { status: null, markings: null, svg: null } });
    if (path.endsWith("/markings/confirm")) {
      return route.fulfill({ json: { status: "confirmed", markings: { face: ["star"], legs: { leftFore: "none", rightFore: "none", leftHind: "none", rightHind: "none" }, description: "Star." }, svg: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 32 32\"><circle cx=\"16\" cy=\"16\" r=\"8\"/></svg>" } });
    }
    if (path.endsWith("/filing-photos/check")) return route.fulfill({ json: { ok: true, issues: [] } });
    if (path.endsWith("/prefill")) return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    if (path === "/api/registry-documents/signature") return route.fulfill({ json: { signature: null } });
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (request.method() === "POST" && path.endsWith("/email-aqha")) {
      statuses.push("submitted");
      return route.fulfill({
        json: {
          ok: true,
          emailedTo: "registration@aqha.org",
          cc: "jason@example.test",
          replyTo: "jason@example.test",
          filename: "aqha_registration_application-Jes_Golden.pdf",
          sentAt: "2026-12-26T00:00:00.000Z",
          savedToHorse: true,
          savedCopy: { id: "55555555-5555-4555-8555-555555555555", kind: "registration", label: "Submitted REGISTRATION APPLICATION" },
          filing: { status: "submitted", method: "email" },
        },
      });
    }
    if (request.method() === "GET" && (path === "/api/ai/status" || path === "/api/claim-game/status")) {
      return route.fulfill({ json: { available: false, complimentary: false, hasAccess: false } });
    }
    if (request.method() === "POST" && path.endsWith("/status")) {
      const body = request.postDataJSON() as { status?: string } | null;
      statuses.push(body?.status ?? "");
      return route.fulfill({ json: { filing: { status: body?.status ?? "" } } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${QH}`);
  await expect(page.getByRole("heading", { name: "Jes Golden", exact: true })).toBeVisible({ timeout: 20_000 });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  let taps = 0;
  const click = async (name: string | RegExp) => {
    taps += 1;
    const button = page.getByRole("button", { name });
    if (await button.count()) await button.click();
    else await page.getByRole("radio", { name }).click();
  };
  await expect(fileNext(page)).toBeVisible();
  await page.evaluate(() => {
    const title = document.querySelector(".cm-horse-identity h1");
    if (title) title.textContent = "Jes Golden With A Very Long Registered Name That Must Stay On The Phone";
    const small = document.querySelector(".fw-next small");
    if (small) small.textContent = "AQHA registration for Jes Golden With A Very Long Registered Name";
  });
  await atWidths(page, async (width) => {
    await profileShot(page, `/opt/cursor/artifacts/fw-file-next-${width}.png`);
  });
  expect(await overflow()).toBeLessThanOrEqual(1);
  const fileNextBox = await fileNext(page).boundingBox();
  expect(fileNextBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  taps += 1;
  await fileNext(page).click();
  await expect(page.getByRole("heading", { name: "Four photos" })).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(1);
  const camera = await page.getByRole("dialog").locator(".fw-tile").first().boundingBox();
  expect(camera?.height ?? 0).toBeGreaterThanOrEqual(44);
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/fw-aqha-photos-${width}.png` });
  });
  taps += 1;
  await page.getByRole("dialog").getByLabel("Upload from library").setInputFiles(["Front", "Rear", "Left side", "Right side"].map((label) => ({ name: `${label}.png`, mimeType: "image/png", buffer: PNG })));
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Mark the white markings" })).toBeVisible();
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/fw-aqha-markings-${width}.png` });
  });
  await page.getByRole("dialog").getByRole("button", { name: "Star", exact: true }).click();
  await click("Looks right");
  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeVisible();
  await expect(page.getByText("Step 3 of 9 · Review")).toBeVisible();
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/fw-aqha-details-${width}.png` });
  });
  await click("Looks right");
  await expect(page.getByRole("heading", { name: "Who owns this horse?" })).toBeVisible();
  taps += 1;
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "New name choices" })).toBeVisible();
  await page.getByLabel("Name Choice 1").fill("Jes Golden");
  taps += 1;
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "How fast should it go?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How fast should it go?" })).toBeVisible();
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/fw-aqha-options-${width}.png` });
  });
  await click("Regular");
  await expect(page.getByRole("heading", { name: "How will you pay?" })).toBeVisible();
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/fw-aqha-payment-${width}.png` });
  });
  await click("I'll write it by hand");
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: /Mare owner at foaling/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Each line below is a signature. The highlight sits on that line.")).toBeVisible();
  await expect(page.getByText("0 of 3 signed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign all my spots" })).toBeVisible();
  await expect(page.locator(".fw-zoom-btn")).toHaveCount(0);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    expect(await overflow()).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await atWidths(page, async (width) => {
    await showForm(page);
    await formFits(page);
    await expect(page.locator(".fw-sign-spot").nth(2)).toBeVisible();
    const frame = await page.locator(".fw-sign-frame").boundingBox();
    const canvas = await page.locator(".fw-sign-pages canvas").boundingBox();
    const viewH = page.viewportSize()?.height ?? 900;
    if (width >= 1024) {
      await expect.poll(async () => {
        const box = await page.locator(".fw-sign-pages canvas").boundingBox();
        return Math.round((box?.y ?? 0) + (box?.height ?? 9999));
      }).toBeLessThanOrEqual(viewH - 4);
      const lastLine = await page.locator(".fw-sign-spot").nth(2).boundingBox();
      expect(lastLine!.y + lastLine!.height).toBeLessThan(canvas!.y + canvas!.height);
      const card = await page.locator(".fw-sign-frame").boundingBox();
      const sheet = await page.locator(".fw-sign-pages canvas").boundingBox();
      expect(sheet!.width / (card?.width ?? 1)).toBeGreaterThan(0.45);
      expect(sheet!.y + sheet!.height).toBeLessThanOrEqual(viewH - 4);
      await expect(page.getByRole("button", { name: "Sign all my spots" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Print and sign in ink" })).toBeVisible();
    } else {
      await expect.poll(async () => {
        const card = await page.locator(".fw-sign-frame").boundingBox();
        const sheet = await page.locator(".fw-sign-pages canvas").boundingBox();
        return (sheet?.width ?? 0) / (card?.width ?? 1);
      }).toBeGreaterThan(0.85);
    }
    await page.screenshot({ path: `/opt/cursor/artifacts/fw-sign-fit-${width}.png` });
    if (width < 1024) {
      await page.getByRole("button", { name: "Zoom to my line" }).click();
      await expect(page.getByRole("button", { name: "Show whole form" })).toBeVisible();
      const signAll = page.getByRole("button", { name: "Sign all my spots" });
      const ink = page.getByRole("button", { name: "Print and sign in ink" });
      await expect(signAll).toBeVisible();
      await ink.scrollIntoViewIfNeeded();
      await expect(ink).toBeVisible();
      const uploadBox = await signAll.boundingBox();
      expect(uploadBox!.y).toBeGreaterThan(0);
      expect(uploadBox!.y + uploadBox!.height).toBeLessThanOrEqual(page.viewportSize()!.height - 4);
      await page.screenshot({ path: `/opt/cursor/artifacts/fw-sign-here-${width}.png` });
      await page.getByRole("button", { name: "Show whole form" }).click();
    } else {
      await page.screenshot({ path: `/opt/cursor/artifacts/fw-sign-here-${width}.png` });
      if (width === 1280) {
        await page.getByRole("button", { name: "Zoom to my line" }).click();
        await expect(page.getByRole("button", { name: "Show whole form" })).toBeVisible();
        await expect.poll(async () => {
          const sheet = await page.locator(".fw-sign-pages canvas").boundingBox();
          const card = await page.locator(".fw-sign-frame").boundingBox();
          return (sheet?.width ?? 0) > (card?.width ?? 1) * 1.2;
        }).toBe(true);
        await expect(page.getByRole("button", { name: "Sign all my spots" })).toBeVisible();
        await expect.poll(async () => {
          const line = await page.locator(".fw-sign-spot.is-focus").boundingBox();
          const zoomCard = await page.locator(".fw-sign-pages").boundingBox();
          if (!line || !zoomCard) return 999;
          return Math.abs((line.y + line.height / 2) - (zoomCard.y + zoomCard.height / 2));
        }, { timeout: 4000 }).toBeLessThan(140);
        await page.screenshot({ path: "/opt/cursor/artifacts/fw-sign-zoom-1280.png" });
        await page.getByRole("button", { name: "Show whole form" }).click();
      }
    }
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Mare owner at foaling/ }).click();
  await expect(page.locator(".fw-sign-spot.is-focus")).toBeVisible();
  await page.getByLabel("Type my name").fill("Jason");
  taps += 1;
  await page.getByRole("button", { name: "Sign all my spots" }).click();
  await expect(page.getByText("1 of 3 signed")).toBeVisible();
  taps += 1;
  await page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Print to mail or email AQHA" })).toBeVisible();
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/fw-aqha-send-${width}.png` });
  });
  await click("Email to AQHA");
  await expect(page.getByRole("heading", { name: "Sent to AQHA" })).toBeVisible();
  await expect(page.getByText("A copy was saved to Jes Golden's record.")).toBeVisible();
  expect(statuses).toEqual(["submitted"]);
  expect(taps).toBeGreaterThan(tapCount({ jc: false, identity: true, photosReady: false, markingsConfirmed: false, missing: 0, card: true }));

  await page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.evaluate(() => localStorage.clear());
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.reload();
  let desktop = 0;
  const tap = async (name: string | RegExp) => {
    desktop += 1;
    const button = page.getByRole("button", { name });
    if (await button.count()) await button.click();
    else await page.getByRole("radio", { name }).click();
  };
  const shot = async (name: string) => {
    await settle(page);
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/fw-aqha-${name}-1280.png` });
  };
  desktop += 1;
  await fileNext(page).click();
  await shot("photos");
  desktop += 1;
  await page.getByRole("dialog").getByLabel("Upload from library").setInputFiles(["Front", "Rear", "Left side", "Right side"].map((label) => ({ name: `${label}.png`, mimeType: "image/png", buffer: PNG })));
  await shot("markings");
  await page.getByRole("dialog").getByRole("button", { name: "Star", exact: true }).click();
  await tap("Looks right");
  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeVisible();
  await shot("details");
  await tap("Looks right");
  desktop += 1;
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Name Choice 1").fill("Jes Golden");
  desktop += 1;
  await page.getByRole("dialog").getByRole("button", { name: "Next", exact: true }).click();
  await tap("Regular");
  await expect(page.getByRole("heading", { name: "How will you pay?" })).toBeVisible();
  await shot("payment");
  await tap("I'll write it by hand");
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: /Mare owner at foaling/ })).toBeVisible({ timeout: 20_000 });
  await showForm(page);
  await formFits(page);
  await page.getByRole("dialog").screenshot({ path: "/opt/cursor/artifacts/fw-sign-here-1280.png" });
  await page.getByLabel("Type my name").fill("Jason");
  desktop += 1;
  await page.getByRole("button", { name: "Sign all my spots" }).click();
  desktop += 1;
  await page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true }).click();
  await shot("send");
  await tap("Email to AQHA");
  await expect(page.getByRole("heading", { name: "Sent to AQHA" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Continue", exact: true }).click();
  expect(desktop).toBe(taps);
});

test("AQHA options is a speed screen of its own", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(`stayblz.filing.${id}.aqha_registration_application`, JSON.stringify({ index: 5, speed: "", payment: "", answers: {}, proposedNames: ["Jes Golden", "", ""], owners: [{ name: "Jason" }], ir: false }));
  }, QH);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true, aiMarkings: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse: jes } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "registration", documents: [form("aqha_registration_application", "REGISTRATION APPLICATION", "registration")] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.endsWith("/markings") && route.request().method() === "GET") return route.fulfill({ json: { status: null, markings: null, svg: null } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${QH}`);
  await fileNext(page).click();
  await expect(page.getByRole("heading", { name: "How fast should it go?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How fast should it go?" })).toBeVisible();
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/fw-aqha-options-${width}.png` });
  });
});

test("Thoroughbred filing stays beside Interactive Registration", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    window.open = () => ({ closed: false }) as Window;
  });
  await page.route("https://www.registry.jockeyclub.com/**", async (route) => {
    await route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Interactive Registration</title><h1>Sign in</h1>" });
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true, aiMarkings: true } });
    if (path === `/api/community/horses/${TB}`) return route.fulfill({ json: { horse: harbor } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${TB}/registry-documents`) {
      return route.fulfill({
        json: {
          breed: "Thoroughbred",
          registry: "Jockey Club",
          groups: [{ category: "registration", documents: [form("jc_registration", "Registration Application", "registration", { submission: { methods: [], methodTypes: [] }, rush: null })] }],
        },
      });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.endsWith("/registry-inbox")) return route.fulfill({ json: { address: "reg-0123456789abcdef0123456789abcdef@stayblz-app.com" } });
    if (path.endsWith("/markings") && request.method() === "GET") return route.fulfill({ json: { status: null, markings: null, svg: null } });
    if (path.endsWith("/markings/confirm")) {
      return route.fulfill({ json: { status: "confirmed", markings: { face: ["star"], legs: { leftFore: "none", rightFore: "none", leftHind: "none", rightHind: "sock" }, description: "Star. Left hind sock." }, svg: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 32 32\"><circle cx=\"16\" cy=\"16\" r=\"8\"/></svg>" } });
    }
    if (path.endsWith("/filing-photos/check")) return route.fulfill({ json: { ok: true, issues: [] } });
    if (request.method() === "GET" && (path === "/api/ai/status" || path === "/api/claim-game/status")) {
      return route.fulfill({ json: { available: false, complimentary: false, hasAccess: false } });
    }
    if (request.method() === "POST" && path.endsWith("/status")) return route.fulfill({ json: { filing: { status: "submitted", method: "online" } } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${TB}`);
  await expandPapers(page, "Registry forms");
  await expect(jcMessages(page)).toBeVisible();
  await expect(page.getByText("reg-0123456789abcdef0123456789abcdef@stayblz-app.com")).toBeVisible();
  await atWidths(page, async (width) => {
    await page.locator(".jc-mail").screenshot({ path: `/opt/cursor/artifacts/jc-messages-${width}.png` });
  });
  let taps = 0;
  const click = async (name: string | RegExp) => {
    taps += 1;
    const button = page.getByRole("button", { name });
    if (await button.count()) await button.click();
    else await page.getByRole("radio", { name }).click();
  };
  taps += 1;
  await fileNext(page).click();
  taps += 1;
  await page.getByRole("dialog").getByLabel("Upload from library").setInputFiles(["Front", "Rear", "Left side", "Right side"].map((label) => ({ name: `${label}.png`, mimeType: "image/png", buffer: PNG })));
  await page.getByRole("dialog").getByRole("button", { name: "Star", exact: true }).click();
  await click("Looks right");
  await expect(page.getByRole("heading", { name: "Does this look right?" })).toBeVisible();
  await click("Looks right");
  await expect(page.getByRole("heading", { name: "Open Interactive Registration" })).toBeVisible();
  await expect(page.getByText("Opens in the browser")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/jc-${width}.png` });
  });
  await click("Open Interactive Registration");
  await expect(page.getByText("In progress at the Jockey Club")).toBeVisible();
  await atWidths(page, async (width) => {
    await profileShot(page, `/opt/cursor/artifacts/fw-jc-alert-${width}.png`);
  });
  await click("I submitted it");
  await expect(page.getByText("Stayblz does not show this form as verified.")).toHaveCount(0);
  expect(taps).toBe(tapCount({ jc: true, identity: true, photosReady: false, markingsConfirmed: false, missing: 0, card: false }));

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${TB}`);
  await expandPapers(page, "Registry forms");
  await expect(jcMessages(page)).toBeVisible();
  await expect(page.getByText("reg-0123456789abcdef0123456789abcdef@stayblz-app.com")).toBeVisible();
  await settle(page);
  await page.locator(".jc-mail").screenshot({ path: "/opt/cursor/artifacts/jc-messages-1280.png" });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await fileNext(page).click();
  await page.getByRole("dialog").getByLabel("Upload from library").setInputFiles(["Front", "Rear", "Left side", "Right side"].map((label) => ({ name: `${label}.png`, mimeType: "image/png", buffer: PNG })));
  await page.getByRole("dialog").getByRole("button", { name: "Star", exact: true }).click();
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.getByRole("button", { name: "Looks right" }).click();
  await expect(page.getByText("Opens in its own window")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await atWidths(page, async (width) => {
    await expect(page.locator("iframe")).toHaveCount(0);
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/jc-split-${width}.png` });
  });
  await page.evaluate(() => { window.open = () => null; });
  await page.getByRole("button", { name: "Open Interactive Registration" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The window was blocked" })).toBeVisible();
  await atWidths(page, async (width) => {
    await page.getByRole("dialog").screenshot({ path: `/opt/cursor/artifacts/jc-split-fallback-${width}.png` });
  });
});

test("signature pad stays on the device and fills only the owner's spots", async ({ page }) => {
  test.setTimeout(90_000);
  const pdf = await samplePdf();
  const posted: string[] = [];
  await page.addInitScript((id) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.signature-review", "aqha_registration_application");
    localStorage.setItem(`stayblz.filing.${id}.aqha_registration_application`, JSON.stringify({ index: 7, speed: "regular", payment: "hand", answers: {}, proposedNames: ["Jes Golden", "", ""], owners: [{ name: "Jason" }], ir: false }));
  }, QH);
  page.on("request", (request) => {
    const body = request.postData() ?? "";
    if (body.includes("data:image") || body.includes("signature")) posted.push(request.url());
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, filingWizard: true, aiMarkings: true } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse: jes } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "registration", documents: [form("aqha_registration_application", "REGISTRATION APPLICATION", "registration")] }] } });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.endsWith("/markings") && route.request().method() === "GET") return route.fulfill({ json: { status: null, markings: null, svg: null } });
    if (path.endsWith("/prefill")) return route.fulfill({ status: 200, contentType: "application/pdf", body: pdf });
    if (path === "/api/registry-documents/signature") return route.fulfill({ json: { signature: null } });
    if (path.includes("/horse-papers")) return route.fulfill({ json: { papers: [], role: "lead" } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${QH}`);
  await fileNext(page).click();
  await expect(page.getByRole("heading", { name: "Sign here" })).toBeVisible();
  await expect(page.locator(".fw-sign-pages canvas")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("0 of 3 signed")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Remember on this device" })).toHaveAttribute("aria-pressed", "false");
  await page.getByLabel("Type my name").fill("Jason");
  await page.locator(".fw-pad").scrollIntoViewIfNeeded();
  await atWidths(page, async (width) => {
    await showForm(page);
    await formFits(page);
    if (width < 1024) await page.locator(".fw-sign-scroll").evaluate((el) => { el.scrollTop = 0; });
    await page.screenshot({ path: `/opt/cursor/artifacts/fw-signature-pad-${width}.png` });
  });
  await page.getByRole("button", { name: "Sign all my spots" }).click();
  await expect(page.getByText("1 of 3 signed")).toBeVisible();
  await expect(page.locator(".fw-sign-spot.is-signed")).toHaveCount(1);
  await atWidths(page, async (width) => {
    await showForm(page);
    await formFits(page);
    if (width < 1024) await page.locator(".fw-sign-scroll").evaluate((el) => { el.scrollTop = 0; });
    await page.screenshot({ path: `/opt/cursor/artifacts/fw-signed-preview-${width}.png` });
  });
  expect(await page.evaluate(() => localStorage.getItem("stayblz.signature"))).toBeNull();
  expect(posted.filter((url) => url.includes("signature") && !url.includes("/api/registry-documents/signature"))).toEqual([]);
});
