/**
 * Saved claiming value on /h/:id. The horse below is fixture data for this file only.
 */
import { expect, test } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJHdW5zIExvYWRlZCIsImJyZWVkIjoiVGhvcm91Z2hicmVkIiwidHJhaW5lciI6IlNhZmZpZSBBIEpvc2VwaCBKciIsInN0YXJ0cyI6MSwid2lucyI6MSwicGxhY2VzIjoxLCJsb2ciOjF9";

const saved = {
  stored: true,
  unavailable: false,
  horseName: "Guns Loaded",
  nameLine: "Guns Loaded (Gun Runner × Loaded Smile (Distorted Humor))",
  pedigree: "Gun Runner × Loaded Smile (Distorted Humor)",
  sex: "gelding",
  sexLine: "Sex: GELDING — NO BREEDING FUTURE.",
  breedingFutureLabel: "GELDING — NO BREEDING FUTURE",
  gelding: true,
  age: 5,
  followPath: `/h/${ID}?promptFollow=1`,
  updatedAt: "2026-12-18T16:15:00.000Z",
  notChecked: ["Vet's list: Not checked"],
  entries: [{
    id: "11111111-1111-4111-8111-111111111111",
    raceDate: "2026-12-20",
    trackName: "Delta Downs",
    raceNumber: 2,
    claimingPrice: 25000,
    tier: "$25k–$49k",
    ownBlackType: { confirmed: true, text: "At 4: 3rd a listed stakes", status: "At 4: 3rd a listed stakes" },
    firstDamBlackType: { confirmed: null, text: null, damName: "Loaded Smile", status: "Not checked" },
    record: "18 sts: 4-3-2",
    earningsUsd: 180000,
    earningsToTag: 7.2,
    earningsComparedWithTag: "Career earnings $180,000 (7.2x the $25,000 tag)",
    salesHistory: { salesPq: null, catalogSales: null, maxSalePriceUsd: 90000 },
    saleToTag: 3.6,
    saleComparedWithTag: "Sale price $90,000 (3.6x the $25,000 tag)",
    whyValue: "Own black type and earnings above the tag.",
    riskFlags: [],
    scratched: false,
    alsoEligible: false,
    longLayoff: true,
    layoffDays: 120,
    vetsList: { checked: false, onList: null, status: "Not checked" },
    notChecked: ["Vet's list: Not checked"],
  }],
};

async function saveShot(page: import("@playwright/test").Page, file: string) {
  const dest = test.info().outputPath(file);
  await page.screenshot({ path: dest, fullPage: true });
  await mkdir("/opt/cursor/artifacts", { recursive: true }).catch(() => undefined);
  await copyFile(dest, `/opt/cursor/artifacts/${file}`).catch(() => undefined);
}

test("a public horse shows saved claiming value and keeps follow account creation", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === `/api/public/horses/${ID}/claim-value`) return route.fulfill({ json: saved });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${ID}?promptFollow=1`);
  await expect(page.getByRole("heading", { name: "Guns Loaded" })).toBeVisible();
  await expect(page.getByText("Guns Loaded (Gun Runner × Loaded Smile (Distorted Humor))")).toBeVisible();
  await expect(page.getByText("Gelding").first()).toBeVisible();
  await expect(page.getByText("GELDING — NO BREEDING FUTURE")).toHaveCount(0);
  await expect(page.getByText("At 4: 3rd a listed stakes")).toBeVisible();
  await expect(page.getByText("Career earnings $180,000 (7.2x the $25,000 tag)")).toBeVisible();
  await expect(page.getByText("Sale price $90,000 (3.6x the $25,000 tag)")).toBeVisible();
  await expect(page.getByText("First-dam black type")).toBeVisible();
  await expect(page.getByText("Vet's list: Not checked").first()).toBeVisible();
  await expect(page.getByText("Long layoff · 120d")).toBeVisible();
  await expect(page.getByText("No results")).toHaveCount(0);
  const cta = page.getByRole("link", { name: "Create a free Stayblz account" });
  await expect(cta).toBeVisible();

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const box = await page.evaluate(() => {
      const doc = document.documentElement;
      const small: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>(".ph-cta, .ph-quiet, .ph-follow-btn, .ph button")) {
        const rect = el.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) continue;
        if (rect.width < 43.5 || rect.height < 43.5) small.push(`${el.innerText.slice(0, 40)} ${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`);
      }
      return { overflow: doc.scrollWidth - doc.clientWidth, small };
    });
    expect(box.overflow, `${width} ${box.small.join(" ")}`).toBeLessThanOrEqual(1);
    expect(box.small, box.small.join("\n")).toEqual([]);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await saveShot(page, "claim-value-profile-390.png");
  await page.setViewportSize({ width: 1440, height: 900 });
  await saveShot(page, "claim-value-profile-1440.png");
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await page.setViewportSize({ width: 768, height: 1024 });
  const dark = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(dark).toBeLessThanOrEqual(1);
});

test("a horse with no saved claiming value stays pending", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === `/api/public/horses/${ID}/claim-value`) {
      return route.fulfill({ json: { stored: false, unavailable: false, horseName: "Guns Loaded", breedingFutureLabel: "Not checked", gelding: null, entries: [], notChecked: ["claiming value"] } });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Guns Loaded" })).toBeVisible();
  await expect(page.getByText("Claiming value hasn't been saved for Guns Loaded yet.")).toBeVisible();
  await expect(page.getByText("Nothing is filled in.")).toHaveCount(0);
  await expect(page.getByText("claiming value", { exact: true })).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);
  await expect(page.getByText("$180,000")).toHaveCount(0);
});
