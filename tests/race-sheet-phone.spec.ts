import { test, expect, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

// Race Detail sheet on a phone: the runner list must scroll to the last horse,
// and the Form / Predictions / Result / Briefing tabs must stay readable.
const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const RUNNERS = [
  "Alpha Runner",
  "Bravo Runner",
  "Charlie Runner",
  "Delta Runner",
  "Echo Runner",
  "Foxtrot Runner",
  "Golf Runner",
  "Hotel Runner",
  "India Runner",
  "Juliet Runner",
  "Kilo Runner",
  "Lima Runner",
  "Mike Runner",
  "November Runner",
  "Last Runner Fifteen",
];

const meetingRace = (number: number) => ({
  number,
  name: number === 8 ? "Belmont Claiming" : `Belmont Race ${number}`,
  distance: "6f",
  raceClass: "CLAIMING",
  abandoned: false,
  startTime: `${today()}T20:09:00Z`,
  timezone: "America/Denver",
  runners: 15,
  purse: 30000,
});

function meetingsBody(url: URL) {
  const from = url.searchParams.get("from")!;
  const to = url.searchParams.get("to") ?? from;
  const out = [];
  for (let date = from; date <= to; date = new Date(Date.parse(date + "T12:00:00Z") + 86400000).toISOString().slice(0, 10)) {
    out.push({
      date,
      raceCode: "gallops",
      timezone: "America/Denver",
      track: "Belmont Park",
      slug: "belmont-park",
      country: "us",
      abandoned: false,
      races: Array.from({ length: 10 }, (_, i) => meetingRace(i + 1)),
    });
  }
  return { from, to, partial: false, meetings: out };
}

function raceBody(number: number) {
  return {
    saved: true,
    savedAt: "2026-12-31T21:40:00Z",
    form: {
      date: today(),
      track: "Belmont Park",
      raceNumber: number,
      raceName: meetingRace(number).name,
      distance: "6f",
      raceClass: "CLAIMING",
      conditions: "Open | 4 Year Olds And Up",
      abandoned: false,
      startTime: `${today()}T20:09:00Z`,
      timezone: "America/Denver",
      prizeMoney: "30000",
      purse: 30000,
      claim: 10000,
      numberOfRunners: 15,
      runners: RUNNERS.map((name, i) => ({
        number: i + 1,
        name,
        jockey: "J Rider",
        trainer: "T Handler",
        weight: 122,
        barrier: i + 1,
        age: 4,
        sex: "Gelding",
        sire: "Sire",
        dam: "Dam",
        scratched: false,
        badges: [{ label: "Fighter" }],
      })),
    },
    predictions: null,
    results: null,
  };
}

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (!path.startsWith("/api/stayblz-data/formfav")) return route.fulfill({ status: 403, json: { error: "Private workspace" } });
    if (path.endsWith("/status")) return route.fulfill({ json: { enabled: true } });
    if (path.endsWith("/meetings")) return route.fulfill({ json: meetingsBody(url) });
    if (path.endsWith("/race")) return route.fulfill({ json: raceBody(Number(url.searchParams.get("race") ?? "1")) });
    return route.fulfill({ status: 404, json: { error: "Not found." } });
  });
}

async function openRace(page: Page) {
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Belmont Park/ }).first().click();
  await page.getByRole("button", { name: /R8 Belmont Claiming/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Belmont Claiming" })).toBeVisible();
  await expect(dialog.getByRole("row", { name: /Alpha Runner/ })).toBeVisible();
  return dialog;
}

test("Race Detail sheet at 390px scrolls to the last of 15 runners", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page);
  const dialog = await openRace(page);

  const tabs = dialog.getByRole("navigation", { name: "Race views" });
  await expect(tabs.getByRole("button", { name: "Form" })).toBeVisible();
  await expect(tabs.getByRole("button", { name: "Predictions" })).toBeVisible();
  await expect(tabs.getByRole("button", { name: "Result" })).toBeVisible();
  await expect(tabs.getByRole("button", { name: "Briefing" })).toBeVisible();
  const tabBox = await tabs.boundingBox();
  expect(tabBox?.height ?? 0).toBeGreaterThanOrEqual(40);

  const last = dialog.getByRole("row", { name: /Last Runner Fifteen/ });
  await expect(last).toBeAttached();

  const scrolled = await dialog.evaluate((node) => {
    const body = node.querySelector<HTMLElement>(".sd-modal-body");
    const table = node.querySelector<HTMLElement>(".sd-eq");
    if (!body || !table) return { bodyCanScroll: false, tableClipped: true, bodyScroll: 0 };
    const tableClipped = table.scrollHeight > table.clientHeight + 2;
    body.scrollTop = body.scrollHeight;
    return {
      bodyCanScroll: body.scrollHeight > body.clientHeight + 8,
      tableClipped,
      bodyScroll: body.scrollTop,
    };
  });
  expect(scrolled.tableClipped, "runner list is not a clipped inner box").toBe(false);
  expect(scrolled.bodyCanScroll, "sheet body can scroll").toBe(true);
  expect(scrolled.bodyScroll).toBeGreaterThan(0);

  await dialog.locator(".sd-modal-body").evaluate((body) => {
    body.scrollTop = 0;
  });
  await dialog.locator(".sd-modal-body").hover();
  await page.mouse.wheel(0, 4800);
  await expect.poll(async () => dialog.locator(".sd-modal-body").evaluate((body) => body.scrollTop)).toBeGreaterThan(0);
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeVisible();
  const lastBox = await last.boundingBox();
  const sheetBox = await dialog.boundingBox();
  expect(lastBox && sheetBox).toBeTruthy();
  expect(lastBox!.y).toBeGreaterThanOrEqual(sheetBox!.y - 1);
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(sheetBox!.y + sheetBox!.height + 1);

  const nav = dialog.getByTestId("race-nav");
  await expect(nav).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  const navBox = await nav.boundingBox();
  expect(navBox!.y).toBeGreaterThanOrEqual(0);
  expect(navBox!.y + navBox!.height).toBeLessThan(200);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/race-sheet-after-bottom-390.png" });
  await dialog.locator(".sd-modal-body").evaluate((body) => {
    body.scrollTop = 0;
  });
  await page.screenshot({ path: "/opt/cursor/artifacts/race-sheet-after-top-390.png" });
});

test("Race Detail sheet at 1280px still shows every runner by scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mock(page);
  const dialog = await openRace(page);
  await expect(dialog.getByRole("button", { name: "Form" })).toBeVisible();
  const last = dialog.getByRole("row", { name: /Last Runner Fifteen/ });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeVisible();
  await expect(dialog.getByTestId("race-nav")).toBeVisible();
  const tabs = dialog.getByRole("navigation", { name: "Race views" });
  const tabBox = await tabs.boundingBox();
  expect(tabBox?.height ?? 0).toBeGreaterThanOrEqual(40);
});
