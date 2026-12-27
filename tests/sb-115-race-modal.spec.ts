import { test, expect, type Page } from "@playwright/test";

// SB-115: Race Detail modal declutter. Wager-pool pills are gone from the modal header, and the
// runner table's M/L column shows only when at least one runner has a real morning line. APIs mocked.
const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const WAGERS = "Win ($2) / Place ($2) / Show ($2) / Exacta ($1) / Trifecta ($1) / Superfecta ($.10) / Rolling Double ($2) / Rolling Pick 3 ($1) / Early Pick 5 ($.50 - 14% takeout)";

const meetingRace = (number: number) => ({
  number,
  name: number === 1 ? "Turf Paradise Claiming" : "Turf Paradise Allowance",
  distance: "6f",
  raceClass: "CLM",
  wagers: WAGERS,
  abandoned: false,
  startTime: `${today()}T2${number}:00:00Z`,
  timezone: "America/Phoenix",
  runners: 3,
});

function meetingsBody(url: URL) {
  const from = url.searchParams.get("from")!;
  const to = url.searchParams.get("to") ?? from;
  const out = [];
  for (let date = from; date <= to; date = new Date(Date.parse(date + "T12:00:00Z") + 86400000).toISOString().slice(0, 10)) {
    out.push({ date, raceCode: "gallops", timezone: "America/Phoenix", track: "Turf Paradise", slug: "turf-paradise", country: "us", abandoned: false, races: [meetingRace(1), meetingRace(2)] });
  }
  return { from, to, partial: false, meetings: out };
}

// Race 1: some runners have a morning line. Race 2: every morning line is empty, null or a dash.
const ML: Record<number, (string | null)[]> = { 1: ["5-2", null, "8/1"], 2: [null, "—", "-"] };
const NAMES = ["XS NME", "Fedra", "Desert Wind"];

function raceBody(number: number) {
  return {
    form: {
      date: today(),
      track: "Turf Paradise",
      raceNumber: number,
      raceName: meetingRace(number).name,
      distance: "6f",
      surface: "Dirt",
      condition: "Fast",
      weather: "Clear",
      raceClass: "CLAIMING",
      conditions: "3 Year Olds And Up",
      wagers: WAGERS,
      abandoned: false,
      startTime: `${today()}T22:00:00Z`,
      timezone: "America/Phoenix",
      prizeMoney: "12000",
      purse: 12000,
      numberOfRunners: 3,
      runners: NAMES.map((name, i) => ({
        number: i + 1,
        name,
        jockey: "J Rider",
        trainer: "T Handler",
        weight: 122,
        barrier: i + 1,
        age: 4,
        sex: "Gelding",
        morningLine: ML[number][i],
        scratched: false,
        badges: [],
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
    if (!path.startsWith("/api/stayblz-data/formfav")) return route.fulfill({ status: 403, json: { error: "Private workspace" } });
    if (path.endsWith("/status")) return route.fulfill({ json: { enabled: true } });
    if (path.endsWith("/meetings")) return route.fulfill({ json: meetingsBody(url) });
    if (path.endsWith("/race")) return route.fulfill({ json: raceBody(Number(url.searchParams.get("race") ?? "1")) });
    return route.fulfill({ status: 404, json: { error: "Not found." } });
  });
}

async function openRace(page: Page, n: number) {
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Turf Paradise/ }).first().click();
  await page.getByRole("button", { name: new RegExp(`R${n} Turf Paradise`) }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: meetingRace(n).name })).toBeVisible();
  await expect(dialog.getByRole("row", { name: /XS NME/ })).toBeVisible();
  return dialog;
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`SB-115: no wager-pool pills in the Race Detail modal header at ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize(vp);
    await mock(page);
    const dialog = await openRace(page, 1);
    const head = dialog.locator(".sd-detail-head");
    await expect(head).toBeVisible();
    await expect(dialog.getByLabel("Wager menu")).toHaveCount(0);
    await expect(head.locator(".sd-ff-wager, .sd-ff-wagers")).toHaveCount(0);
    for (const text of ["Win ($2)", "Exacta ($1)", "Superfecta", "Rolling", "Pick 3", "Pick 5"]) {
      await expect(head.getByText(text, { exact: false })).toHaveCount(0);
    }
    // Real racing metadata stays.
    await expect(head.getByText(/Turf Paradise · Race 1/)).toBeVisible();
    await expect(head.getByText(/Dirt/)).toBeVisible();
    await expect(head.getByText(/CLAIMING/)).toBeVisible();
    await expect(head.getByText("3 Year Olds And Up")).toBeVisible();
    await expect(head.getByText("Purse")).toBeVisible();
    await expect(dialog.getByTestId("race-nav")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Next race" })).toBeEnabled();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `/workspace/sb115-shots/modal-race1-${vp.width}.png` });
  });

  test(`SB-115: M/L column shows when a runner has a morning line at ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize(vp);
    await mock(page);
    const dialog = await openRace(page, 1);
    const table = dialog.getByRole("table", { name: "Runners" });
    await expect(table.getByRole("columnheader", { name: "M/L" })).toBeVisible();
    await expect(table).not.toHaveClass(/is-no-ml/);
    await expect(dialog.getByRole("row", { name: /XS NME/ }).locator(".sd-eq-ml")).toHaveText("5/2");
    await expect(dialog.getByRole("row", { name: /Fedra/ }).locator(".sd-eq-ml")).toHaveText("—");
    await expect(dialog.getByRole("row", { name: /Desert Wind/ }).locator(".sd-eq-ml")).toHaveText("8/1");
  });

  test(`SB-115: M/L column hides when every runner's morning line is empty at ${vp.width}px`, async ({ page }) => {
    await page.setViewportSize(vp);
    await mock(page);
    const dialog = await openRace(page, 2);
    const table = dialog.getByRole("table", { name: "Runners" });
    await expect(table).toHaveClass(/is-no-ml/);
    await expect(table.getByRole("columnheader", { name: "M/L" })).toHaveCount(0);
    await expect(table.locator(".sd-eq-ml")).toHaveCount(0);
    await expect(table.getByRole("columnheader", { name: "Horse" })).toBeVisible();
    const cols = await table.locator(".sd-eq-head").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    expect(cols).toBe(2);
    // Prev/Next keeps the rule: moving back to race 1 brings M/L back.
    await dialog.getByRole("button", { name: "Previous race" }).click();
    await expect(dialog.getByRole("heading", { name: "Turf Paradise Claiming" })).toBeVisible();
    await expect(dialog.getByRole("table", { name: "Runners" }).getByRole("columnheader", { name: "M/L" })).toBeVisible();
    await page.screenshot({ path: `/workspace/sb115-shots/modal-race1-after-prev-${vp.width}.png` });
  });
}
