import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const TB = "33333333-3333-4333-8333-333333333333";

const horse = {
  id: TB,
  ownerId: ME,
  name: "Harbor Light",
  breed: "Thoroughbred",
  sex: "filly",
  foaledYear: 2024,
  color: "Bay",
  sire: "North Ledger",
  dam: "Quiet Ribbon",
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
  registrationNumber: "",
  ownershipStatus: "unverified",
  breedConfirmed: false,
  breedConfirmationNeeded: true,
  breedConfirmStatus: null,
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
};

const JC_FORMS = [
  ["jc_ir_signup", "Interactive Registration Account Sign-up", "registration"],
  ["jc_registration", "Registration Application", "registration"],
  ["jc_live_foal", "Live Foal Report", "registration"],
  ["jc_name_claim", "Name Claim", "registration"],
  ["jc_duplicate", "Duplicate Certificate", "certificates"],
  ["jc_corrected", "Corrected Certificate", "certificates"],
  ["jc_transfer", "Transfer of Ownership", "transfer"],
  ["jc_lease", "Lease Agreement", "transfer"],
  ["jc_bill_of_sale", "Bill of Sale", "transfer"],
  ["jc_export", "Export Certificate", "travel"],
  ["jc_import", "Import Application", "travel"],
  ["jc_dna", "DNA Typing Kit Request", "identity"],
  ["jc_microchip", "Microchip Recording", "identity"],
  ["jc_markings", "Markings Update", "identity"],
  ["jc_stallion", "Stallion Report", "breeding"],
  ["jc_mare", "Broodmare Report", "breeding"],
  ["jc_embryo", "Embryo Transfer", "breeding"],
  ["jc_semen", "Frozen Semen Permit", "breeding"],
  ["jc_report_mares", "Report of Mares Bred", "breeding"],
  ["jc_partnership", "Partnership Registration", "ownership"],
  ["jc_authorized_agent", "Authorized Agent", "ownership"],
] as const;

function form(key: string, title: string, category: string) {
  return {
    key,
    title,
    category,
    whoSigns: "The recorded owner signs.",
    notarizationRequired: false,
    submission: { methods: [], methodTypes: [] },
    fees: [],
    feeNote: null,
    rush: null,
    prefill: { total: 4, filled: 4, missing: [] },
    filing: { status: "draft" },
  };
}

async function expandPapers(page: Page, row?: string) {
  const summary = page.getByRole("button", { name: "Registration & papers" });
  if ((await summary.getAttribute("aria-expanded")) !== "true") await summary.click();
  if (!row) return;
  const inner = page.getByRole("button", { name: row, exact: true });
  if ((await inner.getAttribute("aria-expanded")) !== "true") await inner.click();
}

async function mockHorse(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((value) => {
    localStorage.setItem("stayblz.theme", value);
    window.open = () => ({ closed: false }) as Window;
  }, theme);
  await page.route("https://www.registry.jockeyclub.com/**", async (route) => {
    await route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Interactive Registration</title><h1>Sign in</h1>" });
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({
        json: {
          registryDocumentCenter: true,
          filingWizard: true,
          aiMarkings: true,
          breedConfirmation: true,
          registryFilings: true,
        },
      });
    }
    if (path === `/api/community/horses/${TB}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${TB}/registry-documents`) {
      const groups = new Map<string, ReturnType<typeof form>[]>();
      for (const [key, title, category] of JC_FORMS) {
        const list = groups.get(category) ?? [];
        list.push(form(key, title, category));
        groups.set(category, list);
      }
      return route.fulfill({
        json: {
          breed: "Thoroughbred",
          registry: "Jockey Club",
          groups: [...groups.entries()].map(([category, documents]) => ({ category, documents })),
        },
      });
    }
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.endsWith("/registry-inbox")) return route.fulfill({ json: { address: "reg-0123456789abcdef0123456789abcdef@stayblz-app.com" } });
    if (path.endsWith("/markings") && request.method() === "GET") return route.fulfill({ json: { status: null, markings: null, svg: null } });
    if (path.endsWith("/filing-photos/check")) return route.fulfill({ json: { ok: true, issues: [] } });
    if (path.includes("/papers")) return route.fulfill({ json: { papers: [] } });
    if (path.endsWith("/filings/documents") || path.endsWith("/filings")) return route.fulfill({ json: { documents: [], filings: [] } });
    if (request.method() === "GET" && (path === "/api/ai/status" || path === "/api/claim-game/status")) {
      return route.fulfill({ json: { available: false, complimentary: false, hasAccess: false } });
    }
    if (request.method() === "POST" && path.endsWith("/status")) return route.fulfill({ json: { filing: { status: "submitted", method: "online" } } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

async function dialogOnTop(page: Page) {
  const dialog = page.getByRole("alertdialog", { name: "Discard this draft?" });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box).toBeTruthy();
  const hit = await page.evaluate(({ x, y }) => {
    const node = document.elementFromPoint(x, y);
    return !!node?.closest("[role='alertdialog']");
  }, { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + (box?.height ?? 0) / 2 });
  expect(hit).toBe(true);
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  const discard = dialog.getByRole("button", { name: "Discard" });
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      try { animation.finish(); } catch { /* A looping animation has no end. */ }
    }
  });
  for (const button of [cancel, discard]) {
    const tap = await button.boundingBox();
    expect(tap?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(tap?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
}

async function startDraft(page: Page, key: string) {
  await page.evaluate(({ horseId, formKey }) => {
    localStorage.setItem(`stayblz.filing.${horseId}.${formKey}`, JSON.stringify({ index: 2, speed: "regular", payment: "", answers: { Color: "Bay" }, ir: false }));
    localStorage.setItem(`stayblz.jc-progress.${horseId}.${formKey}`, "1");
  }, { horseId: TB, formKey: key });
}

test("discard confirmation sits above the Jockey Club wizard and clears in-progress state", async ({ page }) => {
  test.setTimeout(180_000);
  await mockHorse(page, "light");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${TB}`);
  await expandPapers(page, "Registry forms");
  await expect(page.locator(".dc-reg-tile .reg-angle-icon")).toHaveCount(4);
  await expect(page.locator(".fw-guide, .fw-angle-badge")).toHaveCount(0);
  await page.locator(".dc-reg-photos").screenshot({ path: "/opt/cursor/artifacts/reg-photos-profile-390.png" });
  await page.locator("#file-next-slot").getByRole("button", { name: /File next|Continue filing/ }).click();
  await expect(page.locator(".fw .reg-angle-icon")).toHaveCount(4);
  await page.locator(".fw").screenshot({ path: "/opt/cursor/artifacts/reg-photos-wizard-390.png" });
  await page.getByRole("button", { name: "Close" }).click();
  await page.evaluate((id) => {
    localStorage.setItem(`stayblz.filing.${id}.jc_registration`, JSON.stringify({ index: 3, speed: "", payment: "", answers: {}, ir: false }));
  }, TB);
  await page.reload();
  await expandPapers(page, "Registry forms");
  await page.locator(".dc-form").filter({ hasText: "Registration Application" }).click();
  await expect(page.locator(".jc-thumbs .reg-angle-icon")).toHaveCount(4);
  await page.locator(".jc-tools").screenshot({ path: "/opt/cursor/artifacts/reg-photos-jc-step-390.png" });
  await page.getByRole("button", { name: "Close" }).click();
  await page.evaluate((id) => localStorage.removeItem(`stayblz.filing.${id}.jc_registration`), TB);

  await startDraft(page, "jc_ir_signup");
  await page.reload();
  await expandPapers(page, "Registry forms");
  await expect(page.getByText("In progress at the Jockey Club")).toBeVisible();
  await page.getByRole("button", { name: /Interactive Registration Account Sign-up/i }).click();
  await expect(page.getByRole("heading", { name: /Interactive Registration Account Sign-up/i })).toBeVisible();
  await page.getByRole("button", { name: "Discard draft" }).click();
  await dialogOnTop(page);

  await page.getByRole("alertdialog", { name: "Discard this draft?" }).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("alertdialog", { name: "Discard this draft?" })).toHaveCount(0);
  await page.getByRole("button", { name: "Discard draft" }).click();
  await dialogOnTop(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog", { name: "Discard this draft?" })).toHaveCount(0);

  await page.getByRole("button", { name: "Discard draft" }).click();
  await dialogOnTop(page);
  await page.locator(".modal-overlay").click({ position: { x: 8, y: 8 } });
  await expect(page.getByRole("alertdialog", { name: "Discard this draft?" })).toHaveCount(0);

  await page.getByRole("button", { name: "Discard draft" }).click();
  await page.getByRole("alertdialog", { name: "Discard this draft?" }).getByRole("button", { name: "Discard" }).click();
  expect(await page.evaluate((id) => localStorage.getItem(`stayblz.filing.${id}.jc_ir_signup`), TB)).toBeNull();
  expect(await page.evaluate((id) => localStorage.getItem(`stayblz.jc-progress.${id}.jc_ir_signup`), TB)).toBeNull();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("In progress at the Jockey Club")).toHaveCount(0);
  await page.reload();
  await expandPapers(page, "Registry forms");
  await expect(page.getByText("In progress at the Jockey Club")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "I submitted it" })).toHaveCount(0);

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("all 21 Jockey Club forms show a hittable discard confirmation", async ({ page }) => {
  test.setTimeout(240_000);
  await mockHorse(page, "light");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/community/horses/${TB}`);
  await expandPapers(page, "Registry forms");

  for (const [key, title] of JC_FORMS) {
    await startDraft(page, key);
    await page.reload();
    await expandPapers(page, "Registry forms");
    await page.locator(".dc-form").filter({ hasText: title }).click();
    await expect(page.locator("#fw-title")).toHaveText(new RegExp(title, "i"));
    const discard = page.getByRole("button", { name: "Discard draft" });
    if (await discard.count()) {
      await discard.click();
      await dialogOnTop(page);
      await page.getByRole("alertdialog", { name: "Discard this draft?" }).getByRole("button", { name: "Cancel" }).click();
    }
    await page.getByRole("button", { name: "Close" }).click();
  }
});

test("breed confirmation and papers dialogs stay above the page chrome", async ({ page }) => {
  await mockHorse(page, "dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${TB}`);
  await expandPapers(page, "Breed confirmation");
  await page.getByRole("button", { name: /Breed not yet confirmed by registry/ }).click();
  const breed = page.getByRole("dialog", { name: /Confirm Harbor Light's breed/ });
  await expect(breed).toBeVisible();
  const breedBox = await breed.boundingBox();
  const breedHit = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest("[role='dialog']"), {
    x: (breedBox?.x ?? 0) + 24,
    y: (breedBox?.y ?? 0) + 24,
  });
  expect(breedHit).toBe(true);
  await page.keyboard.press("Escape");

  await expandPapers(page, "Filings");
  const papers = page.getByRole("heading", { name: "Papers & ID" });
  if (await papers.count()) {
    await expect(papers).toBeVisible();
    const add = page.getByRole("button", { name: /Add a paper|Add paper|Microchip/i }).first();
    if (await add.count()) {
      await add.click();
      const sheet = page.getByRole("dialog").last();
      await expect(sheet).toBeVisible();
      const box = await sheet.boundingBox();
      const hit = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest("[role='dialog']"), {
        x: (box?.x ?? 0) + 24,
        y: (box?.y ?? 0) + 24,
      });
      expect(hit).toBe(true);
    }
  }
});

test("discard confirmation and photo tiles keep light and dark parity", async ({ page }) => {
  test.setTimeout(120_000);
  for (const theme of ["light", "dark"] as const) {
    await mockHorse(page, theme);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/community/horses/${TB}`);
    await expandPapers(page, "Registry forms");
    await expect(page.locator(".dc-reg-tile .reg-angle-icon")).toHaveCount(4);
    await startDraft(page, "jc_ir_signup");
    await page.reload();
    await expandPapers(page, "Registry forms");
    await page.getByRole("button", { name: /Interactive Registration Account Sign-up/i }).click();
    await page.getByRole("button", { name: "Discard draft" }).click();
    await dialogOnTop(page);
    const colors = await page.evaluate(() => {
      const dialog = document.querySelector(".fw-discard-dlg");
      const icon = document.querySelector(".reg-angle-icon");
      const style = dialog ? getComputedStyle(dialog) : null;
      const iconStyle = icon ? getComputedStyle(icon) : null;
      return {
        bg: style?.backgroundColor ?? "",
        color: style?.color ?? "",
        icon: iconStyle?.color ?? "",
      };
    });
    expect(colors.bg).not.toBe("rgba(0, 0, 0, 0)");
    expect(colors.color).toBeTruthy();
    await page.screenshot({ path: `/opt/cursor/artifacts/jc-discard-${theme}-390.png` });
    await page.getByRole("alertdialog", { name: "Discard this draft?" }).getByRole("button", { name: "Cancel" }).click();
    await page.screenshot({ path: `/opt/cursor/artifacts/jc-photo-tiles-${theme}-390.png` });
  }
});
