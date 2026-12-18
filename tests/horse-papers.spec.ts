import { test, expect, type Page } from "@playwright/test";

// Horse profile → Papers & ID. Every API is mocked: these tests prove the page flow; the backend's
// tests/horse_papers.test.cjs proves who may see what and how files are checked and stored.
const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const PAPER = "33333333-3333-4333-8333-333333333333";

const horseJson = (mine: boolean) => ({
  horse: {
    id: HORSE,
    ownerId: mine ? ME : "99999999-9999-4999-8999-999999999999",
    name: "Quarter Queen",
    breed: "Quarter Horse",
    sex: "mare",
    foaledYear: 2021,
    color: "Sorrel",
    sire: "",
    dam: "",
    status: "racing",
    trainer: "",
    location: "",
    description: "",
    visibility: "members",
    coverImageId: null,
    imageCount: 0,
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    mine,
    role: mine ? "lead" : null,
    raceData: null,
    createdAt: "2026-11-01T12:00:00Z",
    updatedAt: "2026-11-01T12:00:00Z",
    images: [],
    records: [],
    owner: mine
      ? { id: ME, name: "Rita Archer", headline: "", isFollowing: false, me: true }
      : { id: "99999999-9999-4999-8999-999999999999", name: "Sam Stone", headline: "", isFollowing: false, me: false },
    owners: [],
  },
});

type Paper = Record<string, unknown> & { id: string };
const paper = (extra: Record<string, unknown> = {}): Paper => ({
  id: PAPER,
  kind: "coggins",
  label: "",
  number: "",
  issuedOn: null,
  expiresOn: null,
  notes: "",
  file: null,
  addedBy: { id: ME, name: "Rita Archer", me: true },
  canRemove: true,
  createdAt: "2026-12-11T12:00:00Z",
  updatedAt: "2026-12-11T12:00:00Z",
  ...extra,
});

async function mockApp(page: Page, { mine = true, papers = [] as Paper[], failLists = false } = {}) {
  const state = {
    failLists,
    papers,
    adds: [] as unknown[],
    updates: [] as unknown[],
    uploads: [] as { type: string | null; name: string | null; size: number }[],
    removed: [] as string[],
    paperCalls: 0,
    lists: 0,
  };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    // Production's switches for this area (since 2026-12-16 a missing switch means off).
    if (path === "/api/features") return route.fulfill({ json: { registryFilings: true, registryDocumentCenter: true, breedConfirmation: true, ownershipStates: true } });
    if (path === "/api/auth/me" || path === "/api/auth/session")
      return route.fulfill({ json: { user: { id: ME, username: "rita", displayName: "Rita Archer", role: "member" } } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: horseJson(mine) });
    if (path.startsWith(`/api/community/horses/${HORSE}/posts`)) return route.fulfill({ json: { posts: [], next: null } });
    if (path.startsWith("/api/horse-papers/")) {
      state.paperCalls++;
      const rest = path.slice(`/api/horse-papers/${HORSE}`.length);
      if (rest === "" && method === "GET") {
        state.lists++;
        if (state.failLists) return route.fulfill({ status: 503, json: { error: "Horse papers are temporarily unavailable. Please try again." } });
        return route.fulfill({ json: { papers: state.papers, role: "lead" } });
      }
      if (rest === "" && method === "POST") {
        const body = request.postDataJSON();
        state.adds.push(body);
        const created = paper({ ...body, id: `4444444${state.adds.length}-4444-4444-8444-444444444444` });
        state.papers = [...state.papers, created];
        return route.fulfill({ status: 201, json: { paper: created } });
      }
      const fileMatch = /^\/([0-9a-f-]{36})\/file$/.exec(rest);
      if (fileMatch && method === "POST") {
        const size = request.postDataBuffer()?.length ?? 0;
        state.uploads.push({ type: request.headers()["content-type"] ?? null, name: url.searchParams.get("name"), size });
        const updated = { ...state.papers.find((p) => p.id === fileMatch[1])!, file: { name: url.searchParams.get("name"), type: request.headers()["content-type"], size } };
        state.papers = state.papers.map((p) => (p.id === fileMatch[1] ? updated : p));
        return route.fulfill({ json: { paper: updated } });
      }
      const removeMatch = /^\/([0-9a-f-]{36})\/remove$/.exec(rest);
      if (removeMatch) {
        state.removed.push(removeMatch[1]);
        state.papers = state.papers.filter((p) => p.id !== removeMatch[1]);
        return route.fulfill({ json: { ok: true } });
      }
      const editMatch = /^\/([0-9a-f-]{36})$/.exec(rest);
      if (editMatch && method === "POST") {
        const body = request.postDataJSON();
        state.updates.push(body);
        const updated = { ...state.papers.find((p) => p.id === editMatch[1])!, ...body, updatedAt: "2026-12-11T13:00:00Z" };
        state.papers = state.papers.map((p) => (p.id === editMatch[1] ? updated : p));
        return route.fulfill({ json: { paper: updated } });
      }
    }
    return route.fulfill({ status: 403, json: { error: "Not part of this test" } });
  });
  return state;
}


/** Since 2026-12-15 the papers sit in "Registration & papers" → "Filings", both closed at first (open state is remembered). */
async function openPapers(page: Page) {
  const fold = page.getByRole("button", { name: /^Registration & papers/ });
  if ((await fold.getAttribute("aria-expanded")) !== "true") await fold.click();
  const row = page.getByRole("button", { name: "Filings", exact: true });
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  await page.getByRole("tab", { name: "Documents" }).click();
}

const PDF = Buffer.from("%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF");

test("owner adds an expired Coggins with its PDF: saved, uploaded, flagged as expired", async ({ page }) => {
  const state = await mockApp(page);
  await page.goto(`/community/horses/${HORSE}`);
  await openPapers(page);
  const card = page.locator("#papers");
  await expect(card.getByRole("heading", { name: "Papers & ID" })).toBeVisible();
  await expect(card).toContainText("Only the owners see these");
  await expect(card).toContainText("Keep Quarter Queen's microchip number");

  await card.getByRole("button", { name: "Coggins test" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a paper for Quarter Queen" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("What is it")).toHaveValue("coggins");
  await dialog.getByLabel(/Accession \/ test number/).fill("EIA-2024-0110");
  await dialog.getByLabel(/Blood drawn on/).fill("2024-01-10");
  await dialog.getByRole("button", { name: "12 months later" }).click();
  await expect(dialog.getByLabel(/Valid until/)).toHaveValue("2025-01-10");
  await dialog.getByLabel("Photo or PDF of the paper").setInputFiles({ name: "coggins 2024.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(dialog).toContainText("coggins 2024.pdf");
  await dialog.getByRole("button", { name: "Add paper" }).click();
  await expect(dialog).toBeHidden();

  expect(state.adds).toEqual([{ kind: "coggins", label: "", number: "EIA-2024-0110", issuedOn: "2024-01-10", expiresOn: "2025-01-10", notes: "" }]);
  expect(state.uploads).toEqual([{ type: "application/pdf", name: "coggins 2024.pdf", size: PDF.length }]);

  const row = card.locator(".cm-paper");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Coggins test");
  await expect(row).toContainText("EIA-2024-0110");
  await expect(row).toContainText("Blood drawn on Jan 10, 2024");
  await expect(row).toContainText("Valid until Jan 10, 2025");
  await expect(row.locator(".cm-paper-state")).toHaveText(/^Expired \d+ days ago$/);
  await expect(card.getByRole("status")).toContainText("1 paper has expired.");
  const pdf = row.getByRole("link", { name: /PDF/ });
  await expect(pdf).toHaveAttribute("href", new RegExp(`/api/horse-papers/${HORSE}/[0-9a-f-]{36}/file\\?download=1$`));
  await expect(pdf).toHaveAttribute("download", "coggins 2024.pdf");
});

test("microchip number alone; change it; delete only after confirming", async ({ page }) => {
  const state = await mockApp(page, { papers: [paper({ kind: "microchip", number: "985141000123456" })] });
  await page.goto(`/community/horses/${HORSE}`);
  await openPapers(page);
  const card = page.locator("#papers");
  const row = card.locator(".cm-paper");
  await expect(row).toContainText("Microchip / ID");
  await expect(row).toContainText("985141000123456");
  await expect(row.locator(".cm-paper-state")).toHaveCount(0); // no expiry on a chip

  // A paper needs a number, a name or a file.
  await card.getByRole("button", { name: "Add", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add a paper for Quarter Queen" });
  await add.getByRole("button", { name: "Add paper" }).click();
  await expect(add.getByRole("alert")).toContainText("Add the microchip number or a photo / PDF of it.");
  expect(state.adds).toEqual([]);
  await add.getByRole("button", { name: "Cancel" }).click();
  await expect(add).toBeHidden();

  await row.getByRole("button", { name: "Change Microchip / ID" }).click();
  const edit = page.getByRole("dialog", { name: "Change Microchip / ID" });
  await edit.getByLabel(/Microchip number/).fill("985141000999999");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toBeHidden();
  expect(state.updates).toEqual([{ kind: "microchip", label: "", number: "985141000999999", issuedOn: null, expiresOn: null, notes: "" }]);
  await expect(row).toContainText("985141000999999");

  // Closing with unsaved typing asks first.
  await row.getByRole("button", { name: "Change Microchip / ID" }).click();
  await edit.getByLabel(/Note/).fill("Scanned at the track");
  await edit.getByRole("button", { name: "Cancel" }).click();
  const discard = edit.getByRole("group", { name: "Discard your changes?" });
  await expect(discard).toBeVisible();
  await discard.getByRole("button", { name: "Keep editing" }).click();
  await expect(discard).toBeHidden();
  await expect(edit.getByLabel(/Note/)).toHaveValue("Scanned at the track");
  await page.keyboard.press("Escape");
  await discard.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(edit).toBeHidden();
  expect(state.updates).toHaveLength(1);

  await row.getByRole("button", { name: "Delete Microchip / ID" }).click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("Delete Microchip / ID?");
  await ask.getByRole("button", { name: "Cancel" }).click();
  expect(state.removed).toEqual([]);
  await row.getByRole("button", { name: "Delete Microchip / ID" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete paper" }).click();
  await expect(card.locator(".cm-paper")).toHaveCount(0);
  expect(state.removed).toEqual([PAPER]);
  await expect(card.getByRole("button", { name: "Registration papers" })).toBeVisible();
});

test("a failed load shows the error and Try again; other members never see the card", async ({ page }) => {
  const broken = await mockApp(page, { failLists: true, papers: [paper({ kind: "registration", number: "QH-5521873" })] });
  await page.goto(`/community/horses/${HORSE}`);
  await openPapers(page);
  const card = page.locator("#papers");
  await expect(card.getByRole("alert")).toContainText("Horse papers are temporarily unavailable");
  broken.failLists = false;
  await card.getByRole("button", { name: "Try again" }).click();
  await expect(card.locator(".cm-paper")).toContainText("QH-5521873");

  const other = await page.context().newPage();
  const state = await mockApp(other, { mine: false });
  await other.goto(`/community/horses/${HORSE}`);
  await expect(other.getByRole("heading", { level: 1, name: "Quarter Queen" })).toBeVisible();
  await expect(other.locator("#papers")).toHaveCount(0);
  expect(state.paperCalls).toBe(0);
});

test("phone: the card and the dialog fit a 375px screen in light and dark", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await mockApp(page, {
    papers: [
      paper({ kind: "health", label: "Travel certificate for the Ruidoso Downs trip in the summer", number: "CVI-NM-2026-000123", issuedOn: "2026-12-01", expiresOn: "2026-12-31", file: { name: "cvi.jpg", type: "image/jpeg", size: 120000 } }),
    ],
  });
  await page.route("**/api/horse-papers/*/*/file*", (route) => route.fulfill({ status: 200, contentType: "image/jpeg", body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) }));
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((t) => localStorage.setItem("stayblz.theme", t), theme);
    await page.goto(`/community/horses/${HORSE}`);
    await openPapers(page);
    const card = page.locator("#papers");
    await expect(card.locator(".cm-paper")).toContainText("CVI-NM-2026-000123");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await card.getByRole("button", { name: /^Change / }).click();
    const dialog = page.getByRole("dialog", { name: /^Change / });
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375 + 0.5);
    // Closing with typing asks first, and the question comes into view on a phone.
    await dialog.getByLabel(/Note/).fill("Copy in the truck");
    await page.keyboard.press("Escape");
    const discard = dialog.getByRole("group", { name: "Discard your changes?" });
    await expect(discard).toBeInViewport();
    await expect(discard.getByRole("button", { name: "Keep editing" })).toBeFocused();
    await discard.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(dialog).toBeHidden();
  }
});

test.describe("on a device in Manila", () => {
  test.use({ timezoneId: "Asia/Manila" });
  test("race dates on the horse page are the race's own calendar date", async ({ page }) => {
    await mockApp(page);
    await page.route(`**/api/community/horses/${HORSE}`, (route) => {
      const json = horseJson(true);
      Object.assign(json.horse, {
        stats: { starts: 1, wins: 1, places: 0, shows: 0, earningsCents: 120000, lastRace: "2026-03-05" },
        records: [{ id: "r1", raceDate: "2026-03-05", track: "Ruidoso Downs", raceName: "Maiden 350y", distance: "350y", surface: "dirt", finish: 1, fieldSize: 8, earningsCents: 120000, notes: "", fromRaceData: false }],
      });
      return route.fulfill({ json });
    });
    await page.goto(`/community/horses/${HORSE}`);
    await expect(page.getByText("Last raced Mar 5, 2026")).toBeVisible();
    await expect(page.locator(".cm-table tbody td.is-mono").first()).toHaveText("Mar 5, 26");
  });
});
