/**
 * Long optional-claim badges on Claim Game pick cards. Fixture horses only.
 */
import { expect, test, type Page } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

const party = {
  id: "party",
  horseName: "Party In The Army",
  sex: "colt",
  age: 3,
  claimingPrice: 55000,
  claimingLabel: "CLAIM FOR $55,000 (OPTIONAL CLAIMING)",
  sire: "Army Mule",
  dam: "Party Like Grandma",
  damSire: "Desert Party",
  pedigree: "Army Mule × Party Like Grandma, by Desert Party",
  track: "Belmont Park",
  raceNumber: 9,
  raceDate: "2026-12-20",
  postTimeLocal: "1:40 PM",
  postTimeZone: "MT",
  valueScore: 119,
  ownBlackType: true,
  recordLine: "11 sts: 3-5-3",
};

const neighbor = {
  id: "issue",
  horseName: "New Issue",
  sex: "mare",
  age: 4,
  claimingPrice: 5000,
  claimingLabel: "CLAIM FOR $5,000",
  sire: "Munnings",
  dam: "Roadrunner's Honor",
  damSire: "Honor Code",
  pedigree: "Munnings × Roadrunner's Honor, by Honor Code",
  track: "Turfway Park",
  raceNumber: 9,
  raceDate: "2026-12-20",
  postTimeLocal: "9:55 PM",
  postTimeZone: "MT",
  valueScore: 90,
  ownBlackType: true,
  recordLine: "10 sts: 2-1-4",
};

const board = {
  standouts: [party, neighbor],
  tiers: [{ label: "Claiming entries", entries: [party, neighbor] }],
  totalEntries: 2,
};

async function install(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({
        json: {
          available: true,
          hasAccess: true,
          hasConsent: true,
          hasPaymentMethod: true,
          complimentary: false,
          priceCents: 9900,
          priceFormatted: "$99",
          interval: "month",
        },
      });
    }
    if (path === "/api/claim-game/picks") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/preferences") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/board") return route.fulfill({ json: board });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
}

async function saveShot(page: Page, file: string) {
  const dest = test.info().outputPath(file);
  const size = page.viewportSize() ?? { width: 1280, height: 900 };
  const last = page.locator(".cg-pick").last();
  if (await last.count()) await last.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 0));
  const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, scrollHeight) });
  await page.screenshot({ path: dest, fullPage: false });
  await page.setViewportSize(size);
  const artifacts = "/opt/cursor/artifacts";
  await mkdir(artifacts, { recursive: true }).catch(() => undefined);
  await copyFile(dest, `${artifacts}/${file}`).catch(() => undefined);
}

async function stripLines(card: ReturnType<Page["locator"]>) {
  return card.locator(".cg-pick-strip").evaluate((el) => {
    const pieces = [...el.querySelectorAll(".cg-pick-strip-line > span")];
    const rows: { top: number; parts: string[] }[] = [];
    for (const piece of pieces) {
      const top = Math.round(piece.getBoundingClientRect().top);
      const text = (piece.textContent ?? "").trim();
      const last = rows[rows.length - 1];
      if (!last || Math.abs(last.top - top) > 4) rows.push({ top, parts: [text] });
      else last.parts.push(text);
    }
    return rows.map((row) => row.parts.join(" · "));
  });
}

async function checkCards(page: Page, width: number) {
  const name = page.locator(".cg-pick-name").filter({ hasText: "Party In The Army" });
  await expect(name).toBeVisible();
  const card = page.locator(".cg-pick").filter({ hasText: "Party In The Army" });
  await expect(card.locator(".cg-claim-pill")).toHaveText("CLAIM FOR $55,000 (OPTIONAL CLAIMING)");
  const nameBox = await name.boundingBox();
  const cardBox = await card.boundingBox();
  const neighborBox = await page.locator(".cg-pick").filter({ hasText: "New Issue" }).boundingBox();
  expect(nameBox?.width ?? 0, `name width at ${width}`).toBeGreaterThan(140);
  expect(nameBox?.height ?? 99, `name height at ${width}`).toBeLessThan(56);
  const ped = card.locator(".cg-pick-ped");
  const pedBox = await ped.boundingBox();
  expect(pedBox?.width ?? 0, `pedigree width at ${width}`).toBeGreaterThan(140);
  expect(pedBox?.height ?? 99, `pedigree height at ${width}`).toBeLessThan(56);
  if (width >= 768 && cardBox && neighborBox) {
    expect(Math.abs(cardBox.height - neighborBox.height), `row height at ${width}`).toBeLessThan(4);
  }
  const lines = await stripLines(card);
  expect(lines.join(" · "), `strip pieces at ${width}`).toContain("Belmont Park");
  expect(lines.join(" · "), `strip pieces at ${width}`).toContain("Drop claim ~15 min before post");
  for (const line of lines) {
    expect(line, `strip line start at ${width}`).not.toMatch(/^·/);
    expect(line, `strip line end at ${width}`).not.toMatch(/·$/);
    expect(line, `strip whole pieces at ${width}`).not.toMatch(/Belmont$|Race$|Dec$|Drop claim ~15 min before$/);
  }
  const pieceHeights = await card.locator(".cg-pick-strip-line > span").evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().height),
  );
  for (const height of pieceHeights) {
    expect(height, `strip piece height at ${width}`).toBeLessThan(28);
  }
  const pill = card.locator(".cg-claim-pill");
  const pillBox = await pill.boundingBox();
  const tail = pill.locator(".cg-claim-pill-tail");
  await expect(tail).toHaveText("(OPTIONAL CLAIMING)");
  const tailBox = await tail.boundingBox();
  expect(tailBox?.height ?? 99, `claim tail height at ${width}`).toBeLessThan(28);
  if ((pillBox?.height ?? 0) > 40) {
    const leadBox = await pill.locator("span").first().boundingBox();
    expect(tailBox?.y ?? 0, `claim wrap at ${width}`).toBeGreaterThan((leadBox?.y ?? 0) + 8);
  }
  await expect(card.getByRole("link", { name: "Profile" })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("a long optional-claim badge keeps the horse name readable and cards even", async ({ page }) => {
  await install(page);
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.locator(".cg-pick-name").filter({ hasText: "Party In The Army" })).toBeVisible();

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await checkCards(page, width);
    await saveShot(page, `claim-game-claim-badge-board-${width}.png`);
    const card = page.locator(".cg-pick").filter({ hasText: "Party In The Army" });
    const dest = test.info().outputPath(`claim-game-claim-badge-card-${width}.png`);
    await card.screenshot({ path: dest });
    await mkdir("/opt/cursor/artifacts", { recursive: true }).catch(() => undefined);
    await copyFile(dest, `/opt/cursor/artifacts/claim-game-claim-badge-card-${width}.png`).catch(() => undefined);
  }

  await page.getByRole("switch", { name: "Dark mode" }).click();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await checkCards(page, width);
    await saveShot(page, `claim-game-claim-badge-board-${width}-dark.png`);
  }
});
