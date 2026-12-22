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
  await expect(page.getByRole("heading", { name: "Past races & replays" })).toBeVisible();
  await expect(page.getByText("Entered", { exact: true })).toBeVisible();
  await expect(page.getByText("Delta Downs")).toBeVisible();
  await expect(page.getByText("Race clip · 1:24")).toBeVisible();
  await expect(page.getByText("Race replay", { exact: true })).toBeVisible();
  await expect(page.getByText("Full race-day broadcast")).toHaveCount(0);
  await expect(page.getByText("No replay available")).toBeVisible();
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
      for (const el of document.querySelectorAll<HTMLElement>(".ph-cta, .ph-quiet, .ph-follow-btn, .ph-thumb, .ph-credit-btn, .ph button")) {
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
