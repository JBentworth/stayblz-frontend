import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

// Race Detail sheet on a phone: the runner list must stay full height and the sheet body must scroll
// to the last runner. Every API is mocked.

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const RUNNERS = [
  "Out N Out Disgrace",
  "Lucas's Mischief",
  "Bean Machine",
  "Fourth Runner",
  "Fifth Runner",
  "Sixth Runner",
  "Seventh Runner",
  "Eighth Runner",
  "Ninth Runner",
  "Tenth Runner",
  "Eleventh Runner",
  "Twelfth Runner",
  "Thirteenth Runner",
  "Fourteenth Runner",
  "Last Runner Fifteen",
];

function meetingsBody(url: URL) {
  const from = url.searchParams.get("from")!;
  const to = url.searchParams.get("to") ?? from;
  const races = Array.from({ length: 10 }, (_, i) => ({
    number: i + 1,
    name: i === 7 ? "Claiming" : `Belmont Race ${i + 1}`,
    distance: "1 1/16m",
    raceClass: "CLAIMING",
    abandoned: false,
    startTime: `${today()}T20:09:00Z`,
    timezone: "America/Denver",
    runners: 15,
  }));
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
      races,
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
      raceName: number === 8 ? "Claiming" : `Belmont Race ${number}`,
      distance: "1 1/16m",
      condition: "Fast",
      weather: "Clear",
      raceClass: "CLAIMING",
      abandoned: false,
      startTime: `${today()}T20:09:00Z`,
      timezone: "America/Denver",
      prizeMoney: "30000",
      purse_usd: 30000,
      claimingPrice: 10000,
      numberOfRunners: 15,
      conditions: "Open | 4 Year Olds And Up",
      runners: RUNNERS.map((name, i) => ({
        number: i + 1,
        name,
        jockey: "Romero Ramsay Maragh",
        trainer: "Devon Gittens",
        weight: 122,
        barrier: i + 1,
        age: 4,
        sex: "Gelding",
        sire: "Yoshida",
        dam: "Madame G",
        damSire: "Giant's Causeway",
        careerPrizeMoney: null,
        form: "4G",
        last20Starts: null,
        scratched: false,
        stats: null,
        speedMap: null,
        classProfile: null,
        badges: [{ label: "L Lasix", sentiment: "+", detail: "" }],
        jockeyStats: { starts: 550, winPct: 11, itmPct: 38 },
        trainerStats: { starts: 348, winPct: 14, itmPct: 44 },
      })),
    },
    predictions: {
      confidence: "medium",
      modelVersion: "x",
      predictedAt: `${today()}T00:00:00Z`,
      runners: RUNNERS.map((name, i) => ({ number: i + 1, name, winProb: 0.1, placeProb: 0.2, rank: i + 1 })),
    },
    results: null,
  };
}

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (!path.startsWith("/api/stayblz-data/formfav")) return route.fulfill({ status: 403, json: { error: "Private workspace" } });
    if (path.endsWith("/status")) return route.fulfill({ json: { enabled: true } });
    if (path.endsWith("/meetings")) return route.fulfill({ json: meetingsBody(url) });
    if (path.endsWith("/race")) return route.fulfill({ json: raceBody(Number(url.searchParams.get("race") ?? "8")) });
    return route.fulfill({ status: 404, json: { error: "Not found." } });
  });
}

async function openRace(page: Page) {
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Belmont Park/ }).first().click();
  await page.getByRole("button", { name: /R8/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Claiming" })).toBeVisible();
  await expect(dialog.getByText("Out N Out Disgrace")).toBeVisible();
  return dialog;
}

test("race sheet at 390px scrolls to the last of 15 runners", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = await openRace(page);

  const views = dialog.getByRole("navigation", { name: "Race views" });
  await expect(views.getByRole("button", { name: "Form" })).toBeVisible();
  await expect(views.getByRole("button", { name: "Predictions" })).toBeVisible();
  await expect(views.getByRole("button", { name: "Result" })).toBeVisible();
  await expect(views.getByRole("button", { name: "Briefing" })).toBeVisible();
  await expect(dialog.getByTestId("race-nav").getByText("Race 8 of 10")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();

  const layout = await dialog.evaluate((node) => {
    const body = node.querySelector<HTMLElement>(".sd-modal-body")!;
    const list = node.querySelector<HTMLElement>(".sd-eq")!;
    const modal = node as HTMLElement;
    return {
      listClipped: list.scrollHeight - list.clientHeight,
      bodyCanScroll: body.scrollHeight - body.clientHeight,
      modalOverflowY: getComputedStyle(modal).overflowY,
      bodyOverflowY: getComputedStyle(body).overflowY,
      nestedScrollers: [...node.querySelectorAll<HTMLElement>("*")].filter((el) => {
        const style = getComputedStyle(el);
        const scrolls = /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
        return scrolls && el !== body;
      }).length,
    };
  });
  expect(layout.listClipped, "runner list is not clipped inside its own box").toBeLessThanOrEqual(1);
  expect(layout.bodyCanScroll, "sheet body is the vertical scroller").toBeGreaterThan(40);
  expect(layout.bodyOverflowY).toBe("auto");
  expect(layout.nestedScrollers, "no nested vertical scroller traps the runner list").toBe(0);

  const last = dialog.getByText("Last Runner Fifteen");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeVisible();
  const lastBox = await last.boundingBox();
  const sheetBox = await dialog.boundingBox();
  expect(lastBox && sheetBox).toBeTruthy();
  expect(lastBox!.y).toBeGreaterThanOrEqual(sheetBox!.y - 1);
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(sheetBox!.y + sheetBox!.height + 1);

  await expect(dialog.getByRole("button", { name: "Previous race" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Next race" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();

  const scrolled = await dialog.locator(".sd-modal-body").evaluate((body) => body.scrollTop);
  expect(scrolled).toBeGreaterThan(40);

  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/race-sheet-after-390-bottom.png" });
  await dialog.locator(".sd-modal-body").evaluate((body) => {
    body.scrollTop = 0;
  });
  await page.screenshot({ path: "/opt/cursor/artifacts/race-sheet-after-390-top.png" });
});

test("race sheet at 1280px still shows every runner and keeps the dialog layout", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const dialog = await openRace(page);
  await expect(dialog.getByRole("navigation", { name: "Race views" }).getByRole("button", { name: "Form" })).toBeVisible();
  const last = dialog.getByText("Last Runner Fifteen");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box).toBeTruthy();
  expect(box!.width).toBeLessThan(900);
  expect(box!.width).toBeGreaterThan(480);
  const overflow = await dialog.evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
