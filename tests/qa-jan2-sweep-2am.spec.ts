import { test, expect } from "@playwright/test";

const user = { id: "qa-jan2", displayName: "QA Jan 2", role: "member" };

test("SB-130 race Past performances link shows an empty state and skips racing-overview", async ({ page }) => {
  let overviewCalls = 0;
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/public/racing-overview") {
      overviewCalls += 1;
      return route.fulfill({
        json: {
          sections: { racecards: [], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] },
          fetchedAt: "2026-11-04T00:00:00Z",
        },
      });
    }
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
  await page.goto("/pps/by-track?track=Santa%20Anita&date=2027-01-02&from=race");
  await expect(page.getByRole("heading", { name: "Past performances aren't available yet." })).toBeVisible();
  await expect(page.getByText("Stayblz does not have past performance files for Santa Anita on 2027-01-02.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shop by track" })).toBeVisible();
  expect(overviewCalls).toBe(0);
});

test("SB-133 upcoming TV badge sits in the bar above the title", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/tv/status") {
      return route.fulfill({
        json: {
          state: "upcoming",
          title: "Santa Anita Live",
          startsAt: "2027-01-02T20:00:00Z",
          featured: true,
        },
      });
    }
    if (path === "/api/tv/youtube") {
      return route.fulfill({
        json: {
          channels: [],
          videos: [
            {
              id: "abcdefghijk",
              channelId: "c1",
              title: "Santa Anita card",
              kind: "card",
              heading: "Santa Anita card",
              publishedAt: "2027-01-01T20:00:00Z",
              races: 8,
              firstPost: "12:30 PM",
              description: "",
              views: 10,
            },
            {
              id: "lmnopqrstuv",
              channelId: "c1",
              title: "Replay without counts",
              kind: "video",
              heading: "Replay without counts",
              publishedAt: "2027-01-01T18:00:00Z",
              description: "",
              views: 4,
            },
          ],
        },
      });
    }
    if (path === "/api/tv/alerts/mine") return route.fulfill({ json: { enabled: true, alerts: [] } });
    if (path === "/api/tv/replays") return route.fulfill({ json: { replays: [] } });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
  await page.goto("/tv");
  const bar = page.locator(".tvg-screen-bar");
  await expect(bar.getByText("Coming up")).toBeVisible();
  await expect(bar.locator(".tvg-bar-title")).toHaveText("Santa Anita Live");
  const badge = bar.getByText("Coming up");
  const title = bar.locator(".tvg-bar-title");
  const badgeBox = await badge.boundingBox();
  const titleBox = await title.boundingBox();
  expect(badgeBox && titleBox && badgeBox.x + badgeBox.width <= titleBox.x + 1).toBeTruthy();
  await expect(page.getByText("8 races")).toBeVisible();
  await expect(page.getByText("First post")).toBeVisible();
});

test("SB-132 dark Preferences helper text stays readable", async ({ page }) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "dark");
    document.documentElement.dataset.theme = "dark";
  });
  await page.goto("/account/preferences");
  await expect(page.getByRole("heading", { name: "Preferences" })).toBeVisible();
  const contrast = await page.locator(".acct-toggle small").first().evaluate((el) => {
    const parse = (value: string) => {
      const m = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
    };
    const lin = (c: number) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const lum = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const fg = lum(parse(getComputedStyle(el).color));
    let node: HTMLElement | null = el;
    let bg = [11, 31, 20];
    while (node) {
      const color = getComputedStyle(node).backgroundColor;
      if (color && color !== "rgba(0, 0, 0, 0)" && color !== "transparent") {
        bg = parse(color);
        break;
      }
      node = node.parentElement;
    }
    const L1 = Math.max(fg, lum(bg));
    const L2 = Math.min(fg, lum(bg));
    return (L1 + 0.05) / (L2 + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
});
