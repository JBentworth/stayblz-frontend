import { expect, test, type Page } from "@playwright/test";

const consentText = "I agree Stayblz bills Stayblz AI at $19/month for 100 runs, then $0.25 a run. I can cancel anytime.";

function aiStatus(extra: Record<string, unknown> = {}) {
  return {
    available: true,
    configured: true,
    subscribed: true,
    complimentary: true,
    hasConsent: true,
    hasPaymentMethod: true,
    consentVersion: "2026-12-18",
    consentText,
    priceCents: 1900,
    includedRuns: 100,
    overageCents: 25,
    usage: { used: 2, included: 100, remaining: 98, overage: 0, cycle: "Dec 2026", byFeature: [] },
    ...extra,
  };
}

const meeting = {
  date: "2026-12-18",
  raceCode: "gallops",
  timezone: "America/Chicago",
  track: "Remington Park",
  slug: "remington-park",
  country: "us",
  abandoned: false,
  races: [
    {
      number: 1,
      name: "Maiden Claiming",
      distance: "6f",
      raceClass: "Maiden Claiming",
      abandoned: false,
      startTime: "2026-12-18T19:00:00Z",
      timezone: "America/Chicago",
      runners: 8,
      surface: "Dirt",
    },
  ],
};

async function install(page: Page, entitled: boolean) {
  const runs: { path: string; body: unknown }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/ai/status") {
      return route.fulfill({
        json: entitled ? aiStatus() : aiStatus({ complimentary: false, subscribed: false, hasConsent: false }),
      });
    }
    if (path === "/api/ai/usage") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return route.fulfill({ json: { from: "2026-12-18", to: "2026-12-18", partial: false, meetings: [meeting] } });
    }
    if (path === "/api/ai/race-briefing" && method === "POST") {
      runs.push({ path, body: route.request().postDataJSON() });
      return route.fulfill({
        json: {
          headline: "Remington Park, race 1",
          briefing: "Maiden Claiming is the race on the card.",
          angles: ["Eight runners were on the card"],
          notChecked: ["no horse was named"],
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  return runs;
}

async function drawerFits(page: Page) {
  const box = await page.evaluate(() => {
    const doc = document.documentElement;
    const small: string[] = [];
    const nodes = document.querySelectorAll<HTMLElement>(".ai-drawer button, .ai-drawer a, .ai-page button, .ai-page a");
    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.width < 44 || rect.height < 44) small.push(`${el.innerText.replace(/\s+/g, " ").trim().slice(0, 48)} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, small };
  });
  expect(box.overflow, box.small.join("\n")).toBeLessThanOrEqual(1);
  expect(box.small, box.small.join("\n")).toEqual([]);
}

test("a race already on the page briefs itself, with no fields to fill in", async ({ page }) => {
  const runs = await install(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ai?tool=race-briefing&race=Maiden%20Claiming&raceNumber=1&track=Remington%20Park&date=2026-12-18&distance=6f&runners=8");
  const work = page.locator(".ai-work");
  await expect(page.getByRole("heading", { name: "Race Briefing" })).toBeVisible();
  await expect(work.locator("input, textarea")).toHaveCount(0);
  await expect(work.getByRole("button", { name: "Run Stayblz AI" })).toHaveCount(0);
  await expect(page.getByText("Maiden Claiming · Remington Park · Race 1 · 2026-12-18")).toBeVisible();
  await expect(page.getByText("Maiden Claiming is the race on the card.")).toBeVisible();
  await expect(page.getByText("Not checked").first()).toBeVisible();
  await expect(page.getByText("no horse was named")).toBeVisible();
  await expect.poll(() => runs.length).toBe(1);
  expect(runs[0].body).toMatchObject({
    trackName: "Remington Park",
    raceDate: "2026-12-18",
    raceNumber: 1,
    mode: "pre_race",
  });
  expect(JSON.stringify(runs[0].body)).not.toContain("horseName");
  await expect(page.locator(".ai-page")).not.toContainText("$");
  await drawerFits(page);
});

test("the race briefing page lists published races when nothing was opened from a card", async ({ page }) => {
  const runs = await install(page, true);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.goto("/ai?tool=race-briefing");
    await expect(page.getByRole("heading", { name: "Race Briefing" })).toBeVisible();
    await expect(page.locator(".ai-work").locator("input, textarea")).toHaveCount(0);
    const race = page.getByRole("button", { name: "Remington Park, race 1, Maiden Claiming, 2026-12-18" });
    await expect(race).toBeVisible();
    await drawerFits(page);
    if (width === 1440) {
      await race.click();
      await expect(page.getByText("Maiden Claiming is the race on the card.")).toBeVisible();
      await expect.poll(() => runs.length).toBe(1);
      expect(runs[0].body).toMatchObject({ trackName: "Remington Park", raceNumber: 1, raceDate: "2026-12-18", mode: "pre_race" });
    }
  }
});

test("entries and results opens the brief from the race already on the row", async ({ page }) => {
  const runs = await install(page, true);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/stayblz-data");
    await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
    const brief = page.locator(".sd-ff-race-card").getByRole("button", { name: "AI Race Briefing" });
    await expect(brief).toBeVisible();
    await expect(brief).toContainText("AI Briefing");
    const box = await page.evaluate(() => {
      const doc = document.documentElement;
      const button = document.querySelector(".sd-ff-race .ai-launch.is-brief");
      const card = button?.closest(".sd-ff-race-card");
      const rect = button?.getBoundingClientRect();
      const cardRect = card?.getBoundingClientRect();
      return {
        overflow: doc.scrollWidth - doc.clientWidth,
        height: rect?.height ?? 0,
        inside: !!(rect && cardRect && rect.left >= cardRect.left - 0.5 && rect.right <= cardRect.right + 0.5 && rect.top >= cardRect.top - 0.5 && rect.bottom <= cardRect.bottom + 0.5),
      };
    });
    expect(box.overflow).toBeLessThanOrEqual(1);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.inside).toBeTruthy();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data");
  await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
  await page.getByRole("button", { name: "AI Race Briefing" }).click();
  await expect(page.getByRole("dialog", { name: "Race Briefing" })).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Race Briefing" });
  await expect(dialog.locator("input, textarea")).toHaveCount(0);
  await expect(dialog.getByText("Maiden Claiming · Remington Park · Race 1 · 2026-12-18")).toBeVisible();
  await expect(dialog.getByText("Maiden Claiming is the race on the card.")).toBeVisible();
  await expect(dialog).not.toContainText("$");
  await expect.poll(() => runs.length).toBe(1);
  expect(runs[0].body).toMatchObject({
    trackName: "Remington Park",
    raceDate: "2026-12-18",
    raceNumber: 1,
    mode: "pre_race",
    form: { raceName: "Maiden Claiming", distance: "6f", raceClass: "Maiden Claiming", runners: 8, surface: "Dirt" },
  });
});

test("a member who has not agreed does not get a briefing", async ({ page }) => {
  const runs = await install(page, false);
  await page.goto("/ai?tool=race-briefing&raceNumber=1&track=Remington%20Park&date=2026-12-18");
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toBeVisible();
  await expect(page.getByText("Maiden Claiming is the race on the card.")).toHaveCount(0);
  expect(runs).toEqual([]);
});
