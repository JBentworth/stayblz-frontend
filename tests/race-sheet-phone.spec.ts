import { test, expect, type Page, type Locator } from "@playwright/test";
import { mkdir } from "node:fs/promises";

// Race Detail sheet: tabs stay fully visible above the runner table, and the
// sheet scrolls with the mouse wheel and by script over both the header and the list.
const MEETING_DATE = "2026-12-31";
const MEETING_KEY = "2026-12-31-gallops-us-belmont-park";
const RACE_URL = `/stayblz-data?meeting=${MEETING_KEY}&race=2`;

const RUNNERS = [
  "Girvinite",
  "Angelic Angel",
  "Time To Celebrate",
  "Job",
  "Fifth Runner",
  "Sixth Runner",
  "Lake Martin",
  "Derby Comm",
  "Ninth Runner",
  "Sonoran Storm",
];

const meetingRace = (number: number) => ({
  number,
  name: number === 2 ? "Maiden Special Weight" : `Belmont Race ${number}`,
  distance: "6f",
  raceClass: "MAIDEN SPECIAL WEIGHT",
  abandoned: false,
  startTime: `${MEETING_DATE}T17:10:00Z`,
  timezone: "America/Denver",
  runners: RUNNERS.length,
  purse: 85000,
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

const LONG_JOCKEYS = [
  "Tyler Gaffalione",
  "Gokhan Kocakaya",
  "Juan Velazquez",
  "Ricardo Santana Jr",
  "Irad Ortiz Jr",
  "Flavien Prat",
  "Jose L Ortiz",
  "Joel Rosario",
  "John Velazquez",
  "Luis Saez",
];

function raceBody(number: number, jockeys: readonly string[] = RUNNERS.map(() => "Gokhan Kocakaya")) {
  return {
    saved: true,
    savedAt: "2026-12-29T21:02:00Z",
    form: {
      date: MEETING_DATE,
      track: "Belmont Park",
      raceNumber: number,
      raceName: meetingRace(number).name,
      distance: "6f",
      raceClass: "MAIDEN SPECIAL WEIGHT",
      conditions: "Open | 2 Year Olds",
      abandoned: false,
      startTime: `${MEETING_DATE}T17:10:00Z`,
      timezone: "America/Denver",
      prizeMoney: "85000",
      purse: 85000,
      numberOfRunners: RUNNERS.length,
      runners: RUNNERS.map((name, i) => ({
        number: i + 1,
        name,
        jockey: jockeys[i] ?? "Gokhan Kocakaya",
        trainer: "Chetram Bhigroo",
        weight: 122,
        barrier: i + 1,
        age: 2,
        sex: "Colt",
        sire: "Girvin",
        dam: "Lady Pamela",
        scratched: false,
        badges: [],
      })),
    },
    predictions: null,
    results: {
      status: "Final",
      revised: false,
      placings: RUNNERS.map((name, i) => ({
        position: i + 1,
        number: i + 1,
        name,
        jockey: jockeys[i] ?? "Gokhan Kocakaya",
        margin: i === 0 ? null : "1",
        startingPrice: 4.5,
        scratched: false,
      })),
    },
  };
}

async function mock(page: Page, jockeys?: readonly string[]) {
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
    if (path.endsWith("/race")) return route.fulfill({ json: raceBody(Number(url.searchParams.get("race") ?? "2"), jockeys) });
    return route.fulfill({ status: 404, json: { error: "Not found." } });
  });
}

async function openRaceFromUrl(page: Page) {
  await page.goto(RACE_URL);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Maiden Special Weight" })).toBeVisible();
  await expect(dialog.getByRole("row", { name: /Girvinite/ })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`meeting=${MEETING_KEY}.*race=2|race=2.*meeting=${MEETING_KEY}`));
  return dialog;
}

async function bodyScroll(dialog: Locator) {
  return dialog.locator(".sd-modal-body").evaluate((body) => body.scrollTop);
}

async function resetBody(dialog: Locator) {
  await dialog.locator(".sd-modal-body").evaluate((body) => {
    body.scrollTop = 0;
  });
}

async function expectTabsClearOfTable(dialog: Locator) {
  const tabs = dialog.getByRole("navigation", { name: "Race views" });
  for (const name of ["Form", "Predictions", "Result", "Briefing"]) {
    const button = tabs.getByRole("button", { name });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
    const hit = await button.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const mid = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      const lower = document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 3);
      return {
        mid: !!mid && (node === mid || node.contains(mid)),
        lower: !!lower && (node === lower || node.contains(lower)),
      };
    });
    expect(hit.mid, `${name} tab center is not covered`).toBe(true);
    expect(hit.lower, `${name} tab is not half covered by the runner table`).toBe(true);
  }
  await dialog.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
  const gap = await dialog.evaluate((node) => {
    const tabs = node.querySelector(".cm-seg");
    const table = node.querySelector(".sd-eq");
    if (!tabs || !table) return null;
    return table.getBoundingClientRect().top - tabs.getBoundingClientRect().bottom;
  });
  expect(gap, "runner table starts below the tab bar").not.toBeNull();
  expect(gap!).toBeGreaterThanOrEqual(-1);
}

async function expectResultsTabScrollsToLastRunner(dialog: Locator) {
  await dialog.getByRole("button", { name: "Result" }).click();
  await expect(dialog.getByRole("button", { name: "Result" })).toHaveAttribute("aria-pressed", "true");
  const last = dialog.getByRole("row", { name: /Sonoran Storm/ });
  await dialog.locator(".sd-modal-body").evaluate((body) => {
    body.scrollTop = body.scrollHeight;
  });
  await expect(last).toBeVisible();
  const lastBox = await last.boundingBox();
  const sheetBox = await dialog.boundingBox();
  expect(lastBox && sheetBox).toBeTruthy();
  expect(lastBox!.y).toBeGreaterThanOrEqual(sheetBox!.y - 1);
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(sheetBox!.y + sheetBox!.height + 1);
  await dialog.getByRole("button", { name: "Form" }).click();
}

async function expectLastRunnerReachable(dialog: Locator) {
  const last = dialog.getByRole("row", { name: /Sonoran Storm/ });
  await dialog.locator(".sd-modal-body").evaluate((body) => {
    body.scrollTop = body.scrollHeight;
  });
  await expect(last).toBeVisible();
  const lastBox = await last.boundingBox();
  const sheetBox = await dialog.boundingBox();
  expect(lastBox && sheetBox).toBeTruthy();
  expect(lastBox!.y).toBeGreaterThanOrEqual(sheetBox!.y - 1);
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(sheetBox!.y + sheetBox!.height + 1);
}

async function nameLineBreaks(target: Locator) {
  return target.evaluate((node) => {
    const textNode = [...node.childNodes].find((child) => child.nodeType === Node.TEXT_NODE) ?? node;
    const text = textNode.textContent ?? "";
    const range = document.createRange();
    const lines: string[] = [];
    let current = "";
    let lastTop: number | null = null;
    for (let i = 0; i < text.length; i++) {
      range.setStart(textNode, i);
      range.setEnd(textNode, i + 1);
      const rect = range.getBoundingClientRect();
      if (lastTop !== null && Math.abs(rect.top - lastTop) > 2) {
        lines.push(current);
        current = "";
      }
      current += text[i];
      lastTop = rect.top;
    }
    if (current) lines.push(current);
    const midWord = lines.some((line, index) => {
      if (index === 0) return false;
      const prev = lines[index - 1];
      return prev.length > 0 && !/\s$/.test(prev) && !/^\s/.test(line) && !/-$/.test(prev);
    });
    const style = getComputedStyle(node);
    return {
      text: text.trim(),
      lines,
      midWord,
      wordBreak: style.wordBreak,
      overflowWrap: style.overflowWrap,
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
    };
  });
}

async function expectNamesStayWhole(targets: Locator, label: string) {
  const count = await targets.count();
  expect(count, `${label} names are listed`).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const measured = await nameLineBreaks(targets.nth(i));
    expect(measured.wordBreak, `${label} "${measured.text}" word-break`).not.toBe("break-all");
    expect(measured.overflowWrap, `${label} "${measured.text}" overflow-wrap`).not.toBe("anywhere");
    expect(measured.midWord, `${label} "${measured.text}" wraps mid-word as ${measured.lines.join(" | ")}`).toBe(false);
    expect(measured.scrollWidth, `${label} "${measured.text}" stays inside its cell`).toBeLessThanOrEqual(measured.clientWidth + 1);
  }
}

test("Race Detail sheet at 390px keeps tabs clear and scrolls by wheel and script", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page);
  const dialog = await openRaceFromUrl(page);
  await expectTabsClearOfTable(dialog);

  const body = dialog.locator(".sd-modal-body");
  const tableClipped = await dialog.locator(".sd-eq").evaluate((table) => table.scrollHeight > table.clientHeight + 2);
  expect(tableClipped, "runner list is not a clipped inner box").toBe(false);
  expect(await body.evaluate((node) => node.scrollHeight > node.clientHeight + 8), "sheet body can scroll").toBe(true);

  await resetBody(dialog);
  await body.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  expect(await bodyScroll(dialog)).toBeGreaterThan(0);
  await expectLastRunnerReachable(dialog);

  await resetBody(dialog);
  await dialog.getByRole("heading", { name: "Maiden Special Weight" }).hover();
  await page.mouse.wheel(0, 900);
  await expect.poll(() => bodyScroll(dialog)).toBeGreaterThan(0);

  await resetBody(dialog);
  await dialog.getByRole("row", { name: /Girvinite/ }).hover();
  await page.mouse.wheel(0, 900);
  await expect.poll(() => bodyScroll(dialog)).toBeGreaterThan(0);
  await expectLastRunnerReachable(dialog);
  await expectResultsTabScrollsToLastRunner(dialog);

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
  await resetBody(dialog);
  await expectTabsClearOfTable(dialog);
  await page.screenshot({ path: "/opt/cursor/artifacts/race-sheet-after-top-390.png" });
});

test("Race Detail Result and Form names stay whole at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page, LONG_JOCKEYS);
  const dialog = await openRaceFromUrl(page);

  await expectNamesStayWhole(dialog.locator(".sd-eq-sub .cm-link"), "Form");

  await dialog.getByRole("button", { name: "Result" }).click();
  await expect(dialog.getByRole("button", { name: "Result" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("row", { name: /Girvinite/ })).toBeVisible();
  await expectNamesStayWhole(dialog.locator(".sd-result-table .sd-table tbody td:last-child .cm-link"), "Result jockey");

  const last = dialog.getByRole("row", { name: /Sonoran Storm/ });
  await dialog.locator(".sd-modal-body").evaluate((body) => {
    body.scrollTop = body.scrollHeight;
  });
  await expect(last).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  const lastBox = await last.boundingBox();
  const sheetBox = await dialog.boundingBox();
  expect(lastBox && sheetBox).toBeTruthy();
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(sheetBox!.y + sheetBox!.height + 1);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("Race Detail sheet at 1280px still shows every runner by scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mock(page);
  const dialog = await openRaceFromUrl(page);
  await expectTabsClearOfTable(dialog);
  await expectLastRunnerReachable(dialog);
  await expect(dialog.getByTestId("race-nav")).toBeVisible();
});

for (const vp of [
  { width: 1024, height: 574 },
  { width: 1440, height: 900 },
]) {
  test(`Race Detail modal at ${vp.width}x${vp.height} scrolls with the wheel to the last runner`, async ({ page }) => {
    await page.setViewportSize(vp);
    await mock(page);
    const dialog = await openRaceFromUrl(page);
    await expect(dialog.getByRole("row")).toHaveCount(RUNNERS.length + 1);

    const tabs = dialog.getByRole("navigation", { name: "Race views" });
    const tabBox = await tabs.boundingBox();
    expect(tabBox?.height ?? 0).toBeGreaterThanOrEqual(32);
    await expectTabsClearOfTable(dialog);

    const locked = await page.evaluate(() => ({
      body: getComputedStyle(document.body).overflow,
      html: getComputedStyle(document.documentElement).overflow,
    }));
    expect(locked.body).toBe("hidden");
    expect(locked.html).toBe("hidden");

    const modalBox = await dialog.boundingBox();
    expect(modalBox).toBeTruthy();
    expect(modalBox!.y).toBeGreaterThanOrEqual(0);
    expect(modalBox!.y + modalBox!.height).toBeLessThanOrEqual(vp.height + 1);

    const tableFits = await dialog.locator(".sd-eq").evaluate((table) => table.scrollWidth <= table.clientWidth + 1);
    expect(tableFits, "runner table fits the modal width").toBe(true);

    const body = dialog.locator(".sd-modal-body");
    await resetBody(dialog);
    await dialog.locator(".sd-eq").hover();
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, 900);
        return body.evaluate((node) => node.scrollTop + node.clientHeight >= node.scrollHeight - 2);
      })
      .toBe(true);

    const last = dialog.getByRole("row", { name: /Sonoran Storm/ });
    await expect(last).toBeVisible();
    const lastBox = await last.boundingBox();
    const sheetBox = await dialog.boundingBox();
    expect(lastBox && sheetBox).toBeTruthy();
    expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(vp.height + 1);
    expect(sheetBox!.y + sheetBox!.height).toBeLessThanOrEqual(vp.height + 1);
    expect(lastBox!.y).toBeGreaterThanOrEqual(sheetBox!.y - 1);
    expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(sheetBox!.y + sheetBox!.height + 1);

    if (vp.width === 1440) await expectResultsTabScrollsToLastRunner(dialog);

    await expect(dialog.getByTestId("race-nav")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  });
}
