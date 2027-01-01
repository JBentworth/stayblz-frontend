import { test, expect, type Page } from "@playwright/test";

// SB-089: previous / next race inside the Race Detail modal. Every API is mocked.
const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const NAMES: Record<number, string> = { 1: "Santa Anita Maiden", 2: "Santa Anita Claiming", 3: "Santa Anita Allowance" };
const RUNNERS: Record<number, string> = { 1: "Pastelist", 2: "Runyon Canyon", 3: "Ou La La" };

const meetingRace = (number: number) => ({
  number,
  name: NAMES[number],
  distance: "6f",
  raceClass: "MSW",
  abandoned: false,
  startTime: `${today()}T2${number}:00:00Z`,
  timezone: "America/Los_Angeles",
  runners: 3,
});

function meetingsBody(url: URL) {
  const from = url.searchParams.get("from")!;
  const to = url.searchParams.get("to") ?? from;
  const out = [];
  for (let date = from; date <= to; date = new Date(Date.parse(date + "T12:00:00Z") + 86400000).toISOString().slice(0, 10)) {
    out.push(
      { date, raceCode: "gallops", timezone: "America/Los_Angeles", track: "Santa Anita Park", slug: "santa-anita", country: "us", abandoned: false, races: [meetingRace(3), meetingRace(1), meetingRace(2)] },
      { date, raceCode: "gallops", timezone: "America/New_York", track: "Woodbine", slug: "woodbine", country: "ca", abandoned: false, races: [{ ...meetingRace(1), name: "Woodbine Maiden" }] },
    );
  }
  return { from, to, partial: false, meetings: out };
}

function raceBody(track: string, number: number) {
  const name = track === "woodbine" ? "Woodbine Maiden" : NAMES[number];
  const runner = track === "woodbine" ? "Northern Star" : RUNNERS[number];
  return {
    form: {
      date: today(),
      track: track === "woodbine" ? "Woodbine" : "Santa Anita Park",
      raceNumber: number,
      raceName: name,
      distance: "1200m",
      condition: "Fast",
      weather: "Clear",
      raceClass: "MAIDEN SPECIAL WEIGHT",
      abandoned: false,
      startTime: `${today()}T20:00:00Z`,
      timezone: "America/Los_Angeles",
      prizeMoney: "76000",
      numberOfRunners: 1,
      runners: [{ number: 1, name: runner, jockey: "Kazushi Kimura", trainer: "Philip D'Amato", weight: 122, barrier: 1, age: 3, sex: "Filly", sire: null, dam: null, careerPrizeMoney: null, form: "1", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] }],
    },
    predictions: { confidence: "medium", modelVersion: "x", predictedAt: `${today()}T00:00:00Z`, runners: [{ number: 1, name: runner, winProb: 0.3, placeProb: 0.6, rank: 1 }] },
    results: null,
  };
}

async function mock(page: Page, opts: { raceDelayMs?: Record<number, number> } = {}) {
  const requests: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (!path.startsWith("/api/stayblz-data/formfav")) return route.fulfill({ status: 403, json: { error: "Private workspace" } });
    requests.push(path + url.search);
    if (path.endsWith("/status")) return route.fulfill({ json: { enabled: true } });
    if (path.endsWith("/meetings")) return route.fulfill({ json: meetingsBody(url) });
    if (path.endsWith("/race")) {
      const n = Number(url.searchParams.get("race") ?? "1");
      const delay = opts.raceDelayMs?.[n] ?? 0;
      if (delay) await new Promise((r) => setTimeout(r, delay));
      return route.fulfill({ json: raceBody(url.searchParams.get("track") ?? "", n) });
    }
    return route.fulfill({ status: 404, json: { error: "Not found." } });
  });
  return requests;
}

async function openSantaAnitaRace1(page: Page) {
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Santa Anita Park/ }).first().click();
  await page.getByRole("button", { name: /R1 Santa Anita Maiden/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Santa Anita Maiden" })).toBeVisible();
  return dialog;
}

const overflow = (page: Page) =>
  page.evaluate(() => {
    const modal = document.querySelector<HTMLElement>(".modal.sd-modal")!;
    const nav = document.querySelector<HTMLElement>(".sd-race-nav");
    const close = document.querySelector<HTMLElement>(".modal-close")!;
    const navBox = nav?.getBoundingClientRect();
    const closeBox = close.getBoundingClientRect();
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      modal: modal.scrollWidth - modal.clientWidth,
      navRight: navBox ? navBox.right : 0,
      closeLeft: closeBox.left,
      navLeft: navBox ? navBox.left : 0,
      prevH: nav ? nav.querySelector("button")!.getBoundingClientRect().height : 0,
    };
  });

for (const width of [390, 500, 1280]) {
  test(`SB-089: prev/next race inside the race modal at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    await mock(page);
    const dialog = await openSantaAnitaRace1(page);
    const nav = dialog.getByTestId("race-nav");
    await expect(nav).toBeVisible();
    await expect(nav.getByText("Race 1 of 3")).toBeVisible();
    const prev = nav.getByRole("button", { name: "Previous race" });
    const next = nav.getByRole("button", { name: "Next race" });
    await expect(prev).toBeDisabled();
    await expect(next).toBeEnabled();

    // Let the modal's pop-in scale animation finish before measuring tap targets.
    await page.evaluate(() => Promise.all(document.querySelector(".modal.sd-modal")!.getAnimations().map((a) => a.finished)));
    const o = await overflow(page);
    expect(o.doc, "page sideways overflow").toBeLessThanOrEqual(0);
    expect(o.modal, "modal sideways overflow").toBeLessThanOrEqual(0);
    expect(o.navLeft).toBeGreaterThanOrEqual(0);
    expect(o.navRight, "nav does not crowd the close button").toBeLessThanOrEqual(o.closeLeft);
    expect(o.prevH).toBeGreaterThanOrEqual(44);
    await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();

    await next.click();
    await expect(dialog.getByRole("heading", { name: "Santa Anita Claiming" })).toBeVisible();
    await expect(dialog.getByText("Runyon Canyon")).toBeVisible();
    await expect(dialog.getByText("Pastelist")).toHaveCount(0);
    await expect(nav.getByText("Race 2 of 3")).toBeVisible();
    await expect(prev).toBeEnabled();

    await next.click();
    await expect(dialog.getByRole("heading", { name: "Santa Anita Allowance" })).toBeVisible();
    await expect(nav.getByText("Race 3 of 3")).toBeVisible();
    await expect(next).toBeDisabled();
    await expect(prev).toBeEnabled();

    await prev.click();
    await expect(dialog.getByRole("heading", { name: "Santa Anita Claiming" })).toBeVisible();
    await prev.click();
    await expect(dialog.getByRole("heading", { name: "Santa Anita Maiden" })).toBeVisible();
    await expect(dialog.getByText("Pastelist")).toBeVisible();
    await expect(prev).toBeDisabled();

    // Close still works.
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

test("SB-089: the selected tab stays when moving between races, and the modal scrolls back to the top", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await mock(page);
  const dialog = await openSantaAnitaRace1(page);
  await dialog.getByRole("button", { name: "Predictions" }).click();
  await expect(dialog.getByRole("button", { name: "Predictions" })).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => {
    document.querySelector<HTMLElement>(".modal.sd-modal .sd-modal-body")!.scrollTop = 200;
  });
  await dialog.getByRole("button", { name: "Next race" }).click();
  await expect(dialog.getByRole("heading", { name: "Santa Anita Claiming" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Predictions" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.querySelector<HTMLElement>(".modal.sd-modal .sd-modal-body")!.scrollTop)).toBe(0);
});

test("SB-089: a slow next race never shows the previous race's runners", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mock(page, { raceDelayMs: { 2: 1500 } });
  const dialog = await openSantaAnitaRace1(page);
  await expect(dialog.getByText("Pastelist")).toBeVisible();
  await dialog.getByRole("button", { name: "Next race" }).click();
  await expect(dialog.getByText("Pastelist")).toHaveCount(0);
  await expect(dialog.getByText("Runyon Canyon")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Santa Anita Claiming" })).toBeVisible();
});

test("SB-089: Left/Right arrows move between races on desktop, but not while typing in a field", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mock(page);
  const dialog = await openSantaAnitaRace1(page);
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("heading", { name: "Santa Anita Claiming" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("heading", { name: "Santa Anita Allowance" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("heading", { name: "Santa Anita Allowance" })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(dialog.getByRole("heading", { name: "Santa Anita Claiming" })).toBeVisible();

  // A field inside the dialog keeps its own arrow keys.
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.id = "sb089-field";
    input.value = "abc";
    document.querySelector(".modal.sd-modal .sd-modal-body")!.appendChild(input);
  });
  await page.locator("#sb089-field").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(dialog.getByRole("heading", { name: "Santa Anita Claiming" })).toBeVisible();
});

test("SB-089: a standalone single-race card hides prev/next", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mock(page);
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Woodbine/ }).first().click();
  await page.getByRole("button", { name: /R1 Woodbine Maiden/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Woodbine Maiden" })).toBeVisible();
  await expect(dialog.getByTestId("race-nav")).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("heading", { name: "Woodbine Maiden" })).toBeVisible();
});
