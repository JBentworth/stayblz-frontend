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

const structuredBrief = {
  headline: "Remington Park, race 1",
  raceOverview: {
    setup: "Maiden claiming sprint on dirt with eight runners.",
    keyAngle: "Lone speed inside.",
    pace: "The 3 should control the pace.",
  },
  projectedOrder: [
    { place: 1, program: "3", horseName: "Papered Mare", role: "Top Pick", why: "Best last race at this class." },
    { place: 2, program: "1", horseName: "Night Wire", role: "Primary Threat", why: "Presses the pace from the inside." },
    { place: 3, program: "5", horseName: "Dusty Halo", role: "Closer", why: "Needs a pace collapse." },
    { place: 4, program: "2", horseName: "Cold Snap", role: "Live longshot", why: "Fits if the top three duel." },
  ],
  runners: [
    {
      program: "3",
      horseName: "Papered Mare",
      sire: "Khozan",
      dam: "April Rain",
      jockey: "A Rider",
      trainer: "B Trainer",
      formRead: "Won last time at this class.",
      history: { earnings: "$42,000", record: "4-1-1-0", blackType: "Stakes placed", sales: "Sold $18,000 as a yearling", fitness: "Works sharp" },
      connections: { trainerWinPct: 18, trainerItmPct: 41, jockeyWinPct: 22, jockeyItmPct: 49, comboNote: "Hits at 27% together." },
      bloodstock: {
        sireName: "Khozan",
        sireStudFee: "$7,500",
        damName: "April Rain",
        broodmareSire: "Ghostzapper",
        salesData: "Sold $18,000 as a yearling",
        blackTypeFamily: "Dam is stakes placed",
        firstDamHistory: "April Rain won twice and produced one winner.",
      },
    },
    {
      program: "1",
      horseName: "Night Wire",
      sire: "Into Mischief",
      dam: "Quiet Night",
      jockey: "C Rider",
      trainer: "D Trainer",
      formRead: "Lacked room last time.",
    },
  ],
  betStructures: [
    { kind: "Win / Place", ticket: "$6 Win 3", rationale: "Top pick on the lead." },
    { kind: "Exacta", ticket: "3-1", rationale: "Speed exacta." },
    { kind: "Trifecta / Exotics", ticket: "3-1-5", rationale: "Use the closer underneath." },
  ],
  modelTrackRecord: { gradedRaces: 12, topPickWinPct: 25, top3ItmPct: 58 },
};

async function install(page: Page, entitled: boolean, briefing: Record<string, unknown> | null = null, theme: "light" | "dark" = "light") {
  const runs: { path: string; body: unknown }[] = [];
  await page.addInitScript((nextTheme) => localStorage.setItem("stayblz.theme", nextTheme), theme);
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
    if (path === "/api/stayblz-data/formfav/race") {
      return route.fulfill({
        json: {
          form: {
            date: "2026-12-18",
            track: "Remington Park",
            raceNumber: 1,
            raceName: "Maiden Claiming",
            distance: "6f",
            raceClass: "Maiden Claiming",
            surface: "Dirt",
            numberOfRunners: 8,
            startTime: "2026-12-18T19:00:00Z",
            timezone: "America/Chicago",
            runners: [],
          },
          predictions: null,
          results: null,
        },
      });
    }
    if (path === "/api/ai/race-briefing" && method === "POST") {
      runs.push({ path, body: route.request().postDataJSON() });
      return route.fulfill({
        json: briefing ?? {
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

test("a structured briefing shows overview, order, runners, connections, bets, and disclosure", async ({ page }) => {
  await install(page, true, structuredBrief);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.goto("/stayblz-data");
    await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
    await page.getByRole("button", { name: "AI Race Briefing" }).click();
    const dialog = page.getByRole("dialog", { name: "Race Briefing" });
    await expect(dialog.getByText("Race overview & pace setup")).toBeVisible();
    await expect(dialog.getByText("Lone speed inside.")).toBeVisible();
    await expect(dialog.getByText("Projected finish order")).toBeVisible();
    await expect(dialog.getByText("Top Pick", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Primary Threat", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Papered Mare").first()).toBeVisible();
    await expect(dialog.getByText("Khozan × April Rain")).toBeVisible();
    await expect(dialog.getByText("Trainer win")).toBeVisible();
    await expect(dialog.getByText("18%")).toBeVisible();
    await expect(dialog.getByText("Jockey ITM")).toBeVisible();
    await expect(dialog.getByText("Earnings $42,000")).toBeVisible();
    const family = dialog.getByText("Papered Mare").locator("xpath=ancestor::article[1]").getByText("Breeding & Family");
    await family.click();
    await expect(dialog.getByText("Stud fee $7,500")).toBeVisible();
    await expect(dialog.getByText("Dam is stakes placed")).toBeVisible();
    await expect(dialog.getByText("April Rain won twice and produced one winner.")).toBeVisible();
    await expect(dialog.getByText("Night Wire").first()).toBeVisible();
    await expect(dialog.getByText("Night Wire").locator("xpath=ancestor::article[1]")).not.toContainText("Breeding & Family");
    await expect(dialog.getByText("Suggested bet structures")).toBeVisible();
    await expect(dialog.getByText("$6 Win 3")).toBeVisible();
    await expect(dialog.getByText("AI track record")).toBeVisible();
    await expect(dialog.getByText("Graded races")).toBeVisible();
    await expect(dialog.getByText("For entertainment and informational purposes only")).toBeVisible();
    await expect(dialog.getByText("Night Wire").locator("xpath=ancestor::article[1]")).not.toContainText("Trainer win");
    await drawerFits(page);
    const drawer = await page.locator(".ai-drawer.is-brief").boundingBox();
    if (width >= 1280) expect(drawer?.width ?? 0).toBeGreaterThan(700);
    await page.getByRole("button", { name: "Close", exact: true }).click();
  }
});

test("the race detail briefing button opens the same structured drawer", async ({ page }) => {
  await install(page, true, structuredBrief, "dark");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await page.locator(".sd-ff-meeting-toggle").filter({ hasText: "Remington Park" }).click();
  await page.getByRole("button", { name: /Maiden Claiming/ }).click();
  await page.getByRole("dialog", { name: "Remington Park race 1" }).getByRole("button", { name: "AI Race Briefing" }).click();
  const dialog = page.getByRole("dialog", { name: "Race Briefing" });
  await expect(dialog.getByText("Race overview & pace setup")).toBeVisible();
  await expect(dialog.getByText("$6 Win 3")).toBeVisible();
  await drawerFits(page);
});

test("a member who has not agreed does not get a briefing", async ({ page }) => {
  const runs = await install(page, false);
  await page.goto("/ai?tool=race-briefing&raceNumber=1&track=Remington%20Park&date=2026-12-18");
  await expect(page.getByRole("button", { name: "Start Stayblz AI" })).toBeVisible();
  await expect(page.getByText("Maiden Claiming is the race on the card.")).toHaveCount(0);
  expect(runs).toEqual([]);
});
