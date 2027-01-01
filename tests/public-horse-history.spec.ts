import { expect, test } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJHdW5zIExvYWRlZCIsImJyZWVkIjoiVGhvcm91Z2hicmVkIiwidHJhaW5lciI6IlNhZmZpZSBBIEpvc2VwaCBKciIsInN0YXJ0cyI6MCwid2lucyI6MCwicGxhY2VzIjowLCJsb2ciOjB9";

const history = {
  statsWindow: "career",
  careerStats: { starts: 18, wins: 4, earningsUsd: 180000 },
  photo: {
    url: "/api/public/horses/photo-fixture",
    credit: "Jane Photographer",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg",
    verifiedMatch: true,
  },
  videoCoverageNote: "Clips cover stored US races from October 2026.",
  upcoming: {
    status: "entered",
    track: "Delta Downs",
    raceNumber: 2,
    distance: "6 furlongs",
    surface: "dirt",
    postTime: "4:15 PM",
    date: "2026-12-20",
  },
  races: [
    {
      date: "2026-12-12",
      track: "Fair Grounds",
      raceNumber: 7,
      finish: 1,
      fieldSize: 8,
      distance: "1 mile",
      surface: "dirt",
      raceClass: "Allowance",
      jockey: "A Rider",
      trainer: "Saffie A Joseph Jr",
      purse: 50000,
      claimingPrice: 25000,
      video: {
        youtubeId: "abcdefghijk",
        embedUrl: "https://www.youtube-nocookie.com/embed/abcdefghijk?start=12&end=96",
        thumbnailUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
        title: "Fair Grounds Race 7",
        videoKind: "race_clip",
        label: "Race clip",
        startSeconds: 12,
        endSeconds: 96,
      },
    },
    {
      date: "2026-11-02",
      track: "Churchill Downs",
      raceNumber: 4,
      finish: 3,
      fieldSize: 9,
      distance: "6 furlongs",
      surface: "dirt",
      raceClass: "Claiming",
      jockey: "C Rider",
      trainer: "Saffie A Joseph Jr",
      video: {
        youtubeId: "lmnopqrstuv",
        embedUrl: "https://www.youtube-nocookie.com/embed/lmnopqrstuv",
        thumbnailUrl: "https://i.ytimg.com/vi/lmnopqrstuv/hqdefault.jpg",
        title: "Churchill Downs Race 4",
        videoKind: "race_replay",
        label: "Race replay",
      },
    },
    {
      date: "2026-10-18",
      track: "Keeneland",
      raceNumber: 5,
      finish: 6,
      fieldSize: 10,
      video: null,
    },
  ],
};

const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";

async function mockHorse(page: import("@playwright/test").Page, historyBody: unknown | "missing") {
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (url.pathname === "/api/public/racing-horses/history") {
      if (historyBody === "missing") return route.fulfill({ status: 404, json: { error: "missing" } });
      return route.fulfill({ json: historyBody });
    }
    if (url.pathname === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: {
          id: ID,
          name: "Guns Loaded",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Saffie A Joseph Jr",
          starts: 0,
          wins: 0,
          earnings: null,
          statsWindow: "none",
          code: "gallops",
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.route("https://i.ytimg.com/**", (route) => route.fulfill({ contentType: "image/gif", body: Buffer.from(PIXEL.split(",")[1], "base64") }));
  await page.route("**/api/public/horses/photo-fixture", (route) => route.fulfill({ contentType: "image/gif", body: Buffer.from(PIXEL.split(",")[1], "base64") }));
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html><body>player</body></html>" }));
}

test("a race-data horse shows career stats, a verified photo, and race clips", async ({ page }) => {
  await mockHorse(page, history);
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Guns Loaded" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Guns Loaded" })).toBeVisible();
  await page.getByRole("button", { name: "Jane Photographer" }).click();
  await expect(page.getByRole("dialog", { name: "Photo credit" })).toContainText("Jane Photographer");
  await expect(page.getByRole("link", { name: "Source" })).toHaveAttribute("href", "https://commons.wikimedia.org/wiki/File:Example.jpg");
  const stats = page.locator(".ph-stats");
  await expect(stats.locator("dd").nth(0)).toHaveText("18");
  await expect(stats.locator("dd").nth(1)).toHaveText("4");
  await expect(stats.locator("dd").nth(2)).toHaveText("$180,000");
  await expect(page.getByRole("heading", { name: "Race history" })).toBeVisible();
  await expect(page.getByText("Entered", { exact: true })).toBeVisible();
  await expect(page.getByText("Delta Downs")).toBeVisible();
  await expect(page.getByRole("button", { name: "Play Race clip · 1:24" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play Race replay" })).toBeVisible();
  await expect(page.getByText("Full race-day broadcast")).toHaveCount(0);
  await expect(page.locator(".ph-rh-table").getByText("Keeneland")).toBeVisible();
  await expect(page.getByText("Clips cover stored US races from October 2026.")).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);
  await expect(page.getByText("Claiming value", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Play Race clip · 1:24" }).click();
  const frame = page.locator(".ph-player iframe");
  await expect(frame).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/abcdefghijk/);
  await expect(frame).toHaveAttribute("src", /start=12/);
  await expect(frame).toHaveAttribute("src", /end=96/);
  await page.getByRole("button", { name: "Close video" }).click();
  await expect(page.locator(".ph-player iframe")).toHaveCount(0);

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const box = await page.evaluate(() => {
      const doc = document.documentElement;
      const small: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>(".ph-cta, .ph-quiet, .ph-follow-btn, .ph-rh-icon, .ph-credit-btn, .ph button")) {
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
  const phone = await page.evaluate(() => {
    const pageBox = document.querySelector(".ph")?.getBoundingClientRect();
    const claim = document.querySelector(".ph-secondary")?.getBoundingClientRect();
    const log = document.querySelector(".ph-primary")?.getBoundingClientRect();
    return {
      width: pageBox?.width ?? 0,
      stacked: Boolean(claim && log && claim.bottom <= log.top + 1),
    };
  });
  expect(phone.width).toBeGreaterThan(300);
  expect(phone.stacked).toBeTruthy();
  await saveShot(page, "public-horse-history-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  const desktop = await page.evaluate(() => {
    const pageBox = document.querySelector(".ph")?.getBoundingClientRect();
    const claim = document.querySelector(".ph-secondary")?.getBoundingClientRect();
    const log = document.querySelector(".ph-primary")?.getBoundingClientRect();
    const share = document.querySelector(".ph-actions")?.getBoundingClientRect();
    const identity = document.querySelector(".ph-id")?.getBoundingClientRect();
    return {
      width: pageBox?.width ?? 0,
      split: Boolean(claim && log && log.right <= claim.left + 1 && Math.abs(log.top - claim.top) < 24),
      actionsRight: Boolean(share && identity && share.left >= identity.right - 8),
    };
  });
  expect(desktop.width).toBeGreaterThan(900);
  expect(desktop.split).toBeTruthy();
  expect(desktop.actionsRight).toBeTruthy();
  await saveShot(page, "public-horse-history-1280.png");
  await page.setViewportSize({ width: 1440, height: 900 });
  await saveShot(page, "public-horse-history-1440.png");
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await page.setViewportSize({ width: 768, height: 1024 });
  const dark = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(dark).toBeLessThanOrEqual(1);
  await saveShot(page, "public-horse-history-768-dark.png");
});

async function saveShot(page: import("@playwright/test").Page, file: string) {
  const dest = test.info().outputPath(file);
  await page.screenshot({ path: dest, fullPage: true });
  await mkdir("/opt/cursor/artifacts", { recursive: true }).catch(() => undefined);
  await copyFile(dest, `/opt/cursor/artifacts/${file}`).catch(() => undefined);
}

test("a missing history route still renders the horse with honest empty stats", async ({ page }) => {
  await mockHorse(page, "missing");
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Guns Loaded" })).toBeVisible();
  await expect(page.locator(".ph-stats")).toHaveCount(0);
  await expect(page.getByText("No past races on file yet.")).toBeVisible();
  await expect(page.getByText("0 / 0")).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);
});

function careerRace(index: number, extra: Record<string, unknown> = {}) {
  const day = String(20 - (index % 20)).padStart(2, "0");
  return {
    date: `2026-11-${day}`,
    track: index === 0 ? "Oaklawn Park" : `Track ${index + 1}`,
    raceNumber: index + 1,
    raceType: "Claiming",
    breed: "Thoroughbred",
    distance: "6 furlongs",
    surface: "dirt",
    condition: "Fast",
    finish: index === 0 ? 3 : 4,
    fieldSize: 12,
    jockey: "Amir Mendoza",
    odds: "5/2",
    purse: 30000,
    claimingPrice: 12500,
    rating: 84,
    finalTime: "1:11.02",
    chartUrl: "https://www.equibase.com/static/chart/example.html",
    ...extra,
  };
}

test("full career starts render as an Equibase-style table with show all", async ({ page }) => {
  const races = Array.from({ length: 12 }, (_, index) => careerRace(index, index === 0 ? {
    video: {
      youtubeId: "abcdefghijk",
      embedUrl: "https://www.youtube-nocookie.com/embed/abcdefghijk",
      thumbnailUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
      title: "Oaklawn Park Race 1",
      videoKind: "race_replay",
      label: "Race replay",
    },
  } : {}));
  await mockHorse(page, { careerStats: { starts: 12, wins: 1, earningsUsd: 40000 }, races });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Race history" })).toBeVisible();
  await expect(page.getByText("12 races in the log")).toBeVisible();
  const table = page.locator(".ph-rh-table");
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Track" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Time / Fig" })).toBeVisible();
  await expect(table.getByText("Oaklawn Park")).toBeVisible();
  await expect(table.getByText("3/12")).toBeVisible();
  await expect(table.getByText("1:11.02 · 84").first()).toBeVisible();
  await expect(table.getByText("6f Dirt · Fast").first()).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(10);
  await expect(page.getByRole("link", { name: /Chart for Oaklawn Park/ })).toHaveAttribute("href", "https://www.equibase.com/static/chart/example.html");
  await expect(page.getByRole("link", { name: /Chart for Oaklawn Park/ })).toHaveAttribute("target", "_blank");
  await page.getByRole("button", { name: "Show all 12 races" }).click();
  await expect(table.locator("tbody tr")).toHaveCount(12);
  await page.getByRole("button", { name: "Show fewer" }).click();
  await expect(table.locator("tbody tr")).toHaveCount(10);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".ph-rh-table")).toBeHidden();
  const card = page.locator(".ph-rh-card").first();
  await expect(card).toBeVisible();
  await expect(card.getByText("Oaklawn Park")).toBeVisible();
  await expect(card.getByText("Race 1")).toBeVisible();
  await expect(card.getByText("Claiming")).toBeVisible();
  await expect(card.getByText("6f Dirt · Fast")).toBeVisible();
  await expect(card.getByText("3/12")).toBeVisible();
  await expect(card.getByText("Time / Fig 1:11.02 · 84")).toBeVisible();
  await expect(card.getByText("Jockey Amir Mendoza")).toBeVisible();
  await expect(card.getByRole("link", { name: /Chart for Oaklawn Park/ })).toBeVisible();
  await expect(card.getByRole("button", { name: "Play Race replay" })).toBeVisible();
  const phone = await page.evaluate(() => {
    const icons = [...document.querySelectorAll<HTMLElement>(".ph-rh-card .ph-rh-icon")].map((el) => {
      const rect = el.getBoundingClientRect();
      return { w: rect.width, h: rect.height };
    });
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      icons,
      sized: icons.every((box) => box.w >= 43.5 && box.h >= 43.5),
    };
  });
  expect(phone.overflow).toBeLessThanOrEqual(1);
  expect(phone.sized).toBeTruthy();
  await saveShot(page, "public-horse-history-table-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await saveShot(page, "public-horse-history-table-1280.png");
});

test("legacy history rows stay honest with dashes for missing career fields", async ({ page }) => {
  await mockHorse(page, {
    races: [{ date: "2026-12-18", track: "Oaklawn Park", raceNumber: 10, finishPosition: 3, fieldSize: 12, raceClass: "CLAIMING", distance: "1207m", surface: "Good" }],
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${ID}`);
  const table = page.locator(".ph-rh-table");
  await expect(table.getByText("Oaklawn Park")).toBeVisible();
  await expect(table.getByText("CLAIMING")).toBeVisible();
  await expect(table.getByText("3/12")).toBeVisible();
  await expect(table.getByText("6f · Good")).toBeVisible();
  await expect(table.locator("tbody tr td").nth(5)).toHaveText("—");
  await expect(table.getByRole("link", { name: /Chart/ })).toHaveCount(0);
});

test("historyRefreshing shows a status pill and reloads career starts once", async ({ page }) => {
  let calls = 0;
  let firstAt = 0;
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (url.pathname === "/api/public/racing-horses/history") {
      calls += 1;
      if (!firstAt) firstAt = Date.now();
      if (Date.now() - firstAt < 3500) {
        return route.fulfill({
          json: {
            historyRefreshing: true,
            careerStats: { starts: 2, wins: 0 },
            races: [careerRace(0), careerRace(1)],
          },
        });
      }
      return route.fulfill({
        json: {
          historyRefreshing: false,
          careerStats: { starts: 12, wins: 1 },
          races: Array.from({ length: 12 }, (_, index) => careerRace(index)),
        },
      });
    }
    if (url.pathname === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: { id: ID, name: "Guns Loaded", source: "race_data", breed: "Thoroughbred", trainer: "Saffie A Joseph Jr", starts: 0, wins: 0, statsWindow: "none", code: "gallops" },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.goto(`/h/${ID}`);
  await expect(page.getByText("2 races in the log")).toBeVisible();
  await expect(page.getByText("Updating…")).toBeVisible();
  await expect(page.getByText("Loading full career history…")).toHaveCount(0);
  await expect(page.getByText("12 races in the log")).toBeVisible({ timeout: 8000 });
  await expect(page.getByText("Updating…")).toHaveCount(0);
  await expect(page.getByText("Loading full career history…")).toHaveCount(0);
  expect(calls).toBeGreaterThanOrEqual(2);
  expect(calls).toBeLessThanOrEqual(8);
});

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "rita",
  displayName: "Rita Fan",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "rita@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Rita", lastName: "Fan", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const lookupOffer = {
  featureKey: "horse_web_lookup",
  title: "Stayblz Horse Web Lookup",
  description: "Look up one horse on the public web. Stayblz bills each live web lookup. A Stayblz record or a saved lookup is not billed. This is a Stayblz price.",
  priceSummary: "Stayblz Horse Web Lookup — $0.10 per live web lookup",
  priceCents: 10,
  billingUnit: "per_lookup",
  termsVersion: "2026-12-17",
};

async function mockSignedInHorse(
  page: import("@playwright/test").Page,
  options: {
    historyBody: Record<string, unknown>;
    stables?: { id: string; name: string; role: string }[];
    backfill?: (route: import("@playwright/test").Route) => Promise<void> | void;
  },
) {
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: options.stables ?? [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/public/racing-horses/history") return route.fulfill({ json: options.historyBody });
    if (path === "/api/public/racing-horses/history/backfill" && request.method() === "POST") {
      if (options.backfill) return options.backfill(route);
      return route.fulfill({ status: 500, json: { error: "Backfill was not mocked." } });
    }
    if (path === `/api/public/horses/${ID}/share`) {
      return route.fulfill({
        json: {
          id: ID,
          name: "Guns Loaded",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Saffie A Joseph Jr",
          starts: 0,
          wins: 0,
          earnings: null,
          statsWindow: "none",
          code: "gallops",
        },
      });
    }
    if (path === "/api/billing/overview") {
      return route.fulfill({
        json: {
          settings: { mode: "test", enforcePaywalls: false },
          provider: { name: "test", live: false },
          profile: null,
          methods: [],
          subscriptions: [],
          features: [],
          trialUsed: [],
          bills: [],
          autopay: [],
          billers: [],
          catalog: [],
        },
      });
    }
    if (path === "/api/workspace/billing/feature-consents" && request.method() === "GET") {
      return route.fulfill({ json: { hasPaymentMethod: true, features: [{ ...lookupOffer, approved: false, acceptedAt: null, acceptedByUserId: null }] } });
    }
    if (path === "/api/workspace/billing/feature-consents" && request.method() === "POST") {
      return route.fulfill({ status: 201, json: { id: "consent-1", ...(request.postDataJSON() as object), priceSummary: lookupOffer.priceSummary } });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("the career search button stays hidden when web backfill is not offered", async ({ page }) => {
  await mockHorse(page, { ...history, canBackfillWithWeb: false, webBackfillPriceCents: 10, sources: ["sporting_life"] });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Race history" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Search full career/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Search full career/ })).toHaveCount(0);
});

test("the career search button stays unpriced when web backfill is offered", async ({ page }) => {
  await mockHorse(page, {
    careerStats: { starts: 2, wins: 0 },
    races: [careerRace(0), careerRace(1)],
    canBackfillWithWeb: true,
    webBackfillPriceCents: 10,
    sources: ["formfav"],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/h/${ID}`);
  const button = page.getByRole("link", { name: "Search full career" });
  await expect(button).toBeVisible();
  await expect(page.getByText("$0.10")).toHaveCount(0);
  const box = await button.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("link", { name: "Search full career" })).toBeVisible();
  await expect(page.getByText("$0.10")).toHaveCount(0);
  const desktop = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desktop).toBeLessThanOrEqual(1);
});

test("FEATURE_CONSENT_REQUIRED shows the Stayblz $0.10 price only on the approval sheet", async ({ page }) => {
  let calls = 0;
  await mockSignedInHorse(page, {
    historyBody: {
      careerStats: { starts: 2, wins: 0 },
      races: [careerRace(0), careerRace(1)],
      canBackfillWithWeb: true,
      webBackfillPriceCents: 10,
      sources: ["formfav"],
    },
    backfill: (route) => {
      calls += 1;
      if (calls === 1) {
        return route.fulfill({
          status: 402,
          json: {
            error: "Approve Stayblz Horse Web Lookup before a live web horse lookup.",
            code: "FEATURE_CONSENT_REQUIRED",
            featureKey: "horse_web_lookup",
            title: lookupOffer.title,
            description: lookupOffer.description,
            priceSummary: lookupOffer.priceSummary,
            priceCents: 10,
            billingUnit: "per_lookup",
            termsVersion: lookupOffer.termsVersion,
          },
        });
      }
      return route.fulfill({
        json: {
          careerStats: { starts: 2, wins: 0 },
          races: [careerRace(0), careerRace(1)],
          canBackfillWithWeb: false,
          webBackfillPriceCents: 10,
          sources: ["formfav"],
        },
      });
    },
  });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("button", { name: "Search full career" })).toBeVisible();
  await expect(page.getByText("$0.10")).toHaveCount(0);
  await page.getByRole("button", { name: "Search full career" }).click();
  await expect(page.getByText("Stayblz Horse Web Lookup — $0.10 per live web lookup").first()).toBeVisible();
  await expect(page.getByText(/pass-through/i)).toHaveCount(0);
  await page.getByRole("checkbox", { name: /I understand this feature costs/ }).click();
  await page.getByRole("button", { name: "Approve & continue" }).click();
  await expect.poll(() => calls).toBe(2);
});

test("a missing payment method sends the signed-in search to billing methods", async ({ page }) => {
  await mockSignedInHorse(page, {
    historyBody: {
      careerStats: { starts: 2, wins: 0 },
      races: [careerRace(0), careerRace(1)],
      canBackfillWithWeb: true,
      webBackfillPriceCents: 10,
      sources: ["formfav"],
    },
    backfill: (route) =>
      route.fulfill({
        status: 402,
        json: {
          error: "Add a card or US bank account before a live web horse lookup.",
          code: "PAYMENT_METHOD_REQUIRED",
          featureKey: "horse_web_lookup",
          title: lookupOffer.title,
          description: lookupOffer.description,
          priceSummary: lookupOffer.priceSummary,
          priceCents: 10,
          billingUnit: "per_lookup",
          termsVersion: lookupOffer.termsVersion,
          returnTo: `/billing/methods?returnTo=/h/${ID}`,
        },
      }),
  });
  await page.goto(`/h/${ID}`);
  await page.getByRole("button", { name: "Search full career" }).click();
  await expect(page).toHaveURL(new RegExp(`/billing/methods\\?returnTo=${encodeURIComponent(`/h/${ID}`)}`));
  await expect(page.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
});

test("a successful career search updates the race history table in place", async ({ page }) => {
  let posted: unknown = null;
  await mockSignedInHorse(page, {
    historyBody: {
      careerStats: { starts: 2, wins: 0, earningsUsd: 0 },
      races: [careerRace(0), careerRace(1)],
      canBackfillWithWeb: true,
      webBackfillPriceCents: 10,
      sources: ["formfav"],
    },
    backfill: async (route) => {
      posted = route.request().postDataJSON();
      await new Promise((resolve) => setTimeout(resolve, 250));
      return route.fulfill({
        json: {
          careerStats: { starts: 4, wins: 1, earningsUsd: 18000 },
          races: [
            careerRace(0),
            careerRace(1),
            careerRace(2, { track: "Santa Anita", date: "2024-06-01", finish: 1, fieldSize: 8, source: "gemini_web" }),
            careerRace(3, { track: "Del Mar", date: "2024-05-12", finish: 2, fieldSize: 9, source: "gemini_web" }),
          ],
          canBackfillWithWeb: false,
          webBackfillPriceCents: 10,
          sources: ["formfav", "gemini_web"],
        },
      });
    },
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${ID}`);
  await expect(page.getByText("2 races in the log")).toBeVisible();
  await page.getByRole("button", { name: "Search full career" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Searching public career records…" })).toBeVisible();
  await expect(page.getByText("4 races in the log")).toBeVisible();
  await expect(page.locator(".ph-rh-table").getByText("Santa Anita")).toBeVisible();
  await expect(page.locator(".ph-rh-table").getByText("Del Mar")).toBeVisible();
  await expect(page.locator(".ph-stats dd").nth(0)).toHaveText("4");
  await expect(page.locator(".ph-stats dd").nth(1)).toHaveText("1");
  await expect(page.getByRole("button", { name: /Search full career/ })).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);
  expect(posted).toEqual({ code: "gallops", name: "Guns Loaded", returnTo: `/h/${ID}` });
});

test("stored profile facts stay readable on a desktop horse page", async ({ page }) => {
  await mockHorse(page, {
    ...history,
    profile: {
      sex: "Horse",
      color: "Bay",
      foaled: "2020-02-05",
      age: 6,
      stateBred: "KY",
      country: null,
      breeder: "Not on file",
      owner: "Contreras Stable",
      trainer: "Cipriano Contreras",
      jockey: "Amir Mendoza",
      sire: "Into Mischief",
      dam: "Distorted Legacy",
      damSire: "Distorted Humor",
      career: { year: "career", starts: 30, wins: 3, places: 9, shows: 5, earnings: 487357, bestFigure: 111 },
      yearStats: [],
      surfaceSplits: [],
      distanceSplits: [],
      jockeys: [],
      workouts: [],
      sales: "not sold via public auction",
      pedigree: [],
      family: { sire: null, dam: null, damsire: null, siblings: [], inbreeding: null, dosage: null, aptitude: null, summary: null },
      sources: [],
      fetchedAt: null,
      refreshing: false,
    },
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${ID}`);
  const sex = page.locator(".ph-fact-grid .ph-fact").filter({ hasText: "Sex" }).locator("strong");
  await expect(sex).toHaveText("Horse");
  const box = await sex.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(40);
  expect(box?.height ?? 99).toBeLessThan(28);
});
